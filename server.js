const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const compression = require('compression');
require('dotenv').config();
const storage = require('./storage');
const db = require('./db');

process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err.stack || err);
});
process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Rejection:', reason);
});

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

// Core Middleware
app.use(compression());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(cookieParser());

// Canonicalize www.* -> apex domain (301) so Google consolidates Site Name and indexing on one host
app.use((req, res, next) => {
    const rawHost = String(req.get('host') || '');
    if (/^www\./i.test(rawHost)) {
        const protocol = (req.headers['x-forwarded-proto'] && String(req.headers['x-forwarded-proto']).split(',')[0].trim()) || req.protocol || 'https';
        return res.redirect(301, `${protocol}://${rawHost.replace(/^www\./i, '')}${req.originalUrl}`);
    }
    next();
});

// Maintenance, Coming Soon & Page Visibility Middleware with In-Memory Caching
let cachedSiteConfig = null;
let lastConfigCacheTime = 0;

app.locals.invalidateSiteConfigCache = () => {
    cachedSiteConfig = null;
    lastConfigCacheTime = 0;
};

function getCachedSiteConfig(callback) {
    const now = Date.now();
    if (cachedSiteConfig && (now - lastConfigCacheTime < 1500)) {
        return callback(null, cachedSiteConfig);
    }

    let fileSettings = {};
    const mergeSettingsFile = (targetPath) => {
        if (!targetPath || !fs.existsSync(targetPath)) return;
        try {
            const parsed = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
            if (!parsed || typeof parsed !== 'object') return;
            fileSettings = {
                ...fileSettings,
                ...parsed,
                general: { ...(fileSettings.general || {}), ...(parsed.general || {}) },
                pageVisibility: { ...(fileSettings.pageVisibility || {}), ...(parsed.pageVisibility || {}) },
                homeContent: { ...(fileSettings.homeContent || {}), ...(parsed.homeContent || {}) },
                contact: { ...(fileSettings.contact || {}), ...(parsed.contact || {}) }
            };
        } catch (_) {}
    };
    mergeSettingsFile(storage.repoSettingsPath);
    if (storage.settingsPath && storage.settingsPath !== storage.repoSettingsPath) {
        mergeSettingsFile(storage.settingsPath);
    }

    db.all("SELECT key, value FROM settings WHERE key IN ('general', 'pageVisibility', 'homeContent', 'serviceContent', 'socials', 'contact')", (err, rows) => {
        try {
            const merged = {
                general: { ...(fileSettings.general || {}) },
                pageVisibility: {
                    services: true,
                    about: true,
                    blog: true,
                    careers: true,
                    contact: true,
                    ...(fileSettings.pageVisibility || {})
                },
                homeContent: { ...(fileSettings.homeContent || {}) },
                serviceContent: fileSettings.serviceContent || null,
                socials: Array.isArray(fileSettings.socials) ? fileSettings.socials : [],
                contact: { ...(fileSettings.contact || {}) }
            };

            if (!err && Array.isArray(rows)) {
                rows.forEach(row => {
                    if (!row || !row.value) return;
                    try {
                        const parsed = JSON.parse(row.value);
                        if (row.key === 'general') {
                            merged.general = { ...merged.general, ...parsed };
                        } else if (row.key === 'pageVisibility') {
                            merged.pageVisibility = { ...merged.pageVisibility, ...parsed };
                        } else if (row.key === 'homeContent') {
                            merged.homeContent = { ...merged.homeContent, ...parsed };
                        } else if (row.key === 'serviceContent') {
                            merged.serviceContent = parsed;
                        } else if (row.key === 'socials' && Array.isArray(parsed)) {
                            merged.socials = parsed;
                        } else if (row.key === 'contact' && parsed && typeof parsed === 'object') {
                            merged.contact = { ...merged.contact, ...parsed };
                        }
                    } catch (_) {}
                });
            }

            cachedSiteConfig = merged;
            lastConfigCacheTime = Date.now();
            callback(null, merged);
        } catch (e) {
            callback(e, { general: {}, pageVisibility: { services: true, about: true, blog: true, careers: true, contact: true }, homeContent: {} });
        }
    });
}

function isPageVisible(config, pageKey) {
    return !(config && config.pageVisibility && config.pageVisibility[pageKey] === false);
}

function sendPageUnavailable(res) {
    return res.status(404).send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>Page Unavailable | Jyotsnatech</title><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#F8FBFF;color:#1e293b;margin:0;padding:20px;"><div style="max-width:460px;width:100%;background:#fff;padding:36px 32px;border-radius:20px;border:1px solid #e2e8f0;text-align:center;box-shadow:0 20px 40px -15px rgba(15,23,42,0.08);"><h1 style="margin:0 0 12px;font-size:24px;font-weight:800;color:#0f172a;">Page Unavailable</h1><p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">This page is currently unavailable or hidden by the site administrator.</p><a href="/" style="display:inline-block;padding:11px 24px;background:#2563eb;color:#fff;text-decoration:none;border-radius:12px;font-size:13px;font-weight:700;">Return to Home</a></div></body></html>`);
}

app.use((req, res, next) => {
    // 1. FAST-PATH: Immediately pass through all admin, api, static files, previews, and non-GET requests without touching DB
    const isAdmin = req.path.startsWith('/admin') || req.path.startsWith('/api/admin');
    const isApi = req.path.startsWith('/api');
    const isStatic = req.path.match(/\.(css|js|png|jpg|jpeg|gif|svg|mp4|webm|webp|ico|txt|xml|woff|woff2|map)$/i) || req.path.startsWith('/uploads/') || req.path.startsWith('/.well-known/');
    const isExplicitPreview = req.path === '/maintenance' || req.path === '/maintenance.html' || req.path === '/coming-soon' || req.path === '/coming-soon.html';

    if (req.method !== 'GET' || isAdmin || isApi || isStatic || isExplicitPreview) {
        return next();
    }

    // 2. Cached site config evaluation for public GET requests
    getCachedSiteConfig((err, config) => {
        try {
            const settings = (config && config.general) || {};
            const maintenance = settings && settings.maintenance === true;
            const isDeployed = settings ? settings.isDeployed !== false : true;

            if (!isDeployed) {
                const comingSoonPath = path.join(__dirname, 'public', 'coming-soon.html');
                if (fs.existsSync(comingSoonPath)) {
                    return res.sendFile(comingSoonPath);
                }
            }
            if (maintenance) {
                const maintenancePath = path.join(__dirname, 'public', 'maintenance.html');
                if (fs.existsSync(maintenancePath)) {
                    return res.sendFile(maintenancePath);
                }
            }
            next();
        } catch (e) {
            console.error('Maintenance check error:', e.message);
            next();
        }
    });
});

function normalizeDisplayBrand(str) {
    if (typeof str !== 'string' || !str) return str;
    return str
        .replace(/JYOTSNA\s+TECH/g, 'JYOTSNATECH')
        .replace(/Jyotsna\s+Tech/g, 'Jyotsnatech')
        .replace(/JyotsnaTech/g, 'Jyotsnatech')
        .replace(/DIGITAL\s+VENTURES?/g, 'DIGITALVENTURE')
        .replace(/Digital\s*Ventures?/gi, (m) => (m[0] === 'D' ? 'Digitalventure' : 'digitalventure'));
}

function applySiteConfigToHtml(html, pageName, config) {
    const gen = (config && config.general) || {};
    const vis = (config && config.pageVisibility) || {};

    // 1. Apply General Configuration (Site Name, Tagline, Meta Description, Meta Keywords, Analytics)
    const siteName = normalizeDisplayBrand((gen.siteName || '').trim());
    const tagline = normalizeDisplayBrand((gen.tagline || '').trim());
    const description = normalizeDisplayBrand((gen.description || '').trim());
    const metaKeywords = normalizeDisplayBrand((gen.metaKeywords || '').trim());
    const gaId = (gen.googleAnalyticsId || '').trim();

    if (siteName) {
        if (pageName === 'index.html') {
            const fullTitle = tagline ? `${siteName} — ${tagline}` : siteName;
            html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(fullTitle)}</title>`);
        } else {
            html = html.replace(/<title>([\s\S]*?)<\/title>/i, (m, inner) => {
                const updatedInner = inner.replace(/Jyotsnatech|Jyotsna\s*Tech/gi, siteName);
                return `<title>${updatedInner}</title>`;
            });
        }
        html = html.replace(/<meta\s+property=["']og:site_name["'][^>]*>/i, `<meta property="og:site_name" content="${escapeHtmlAttr(siteName)}"/>`);
        html = html.replace(/<meta\s+name=["']application-name["'][^>]*>/i, `<meta name="application-name" content="${escapeHtmlAttr(siteName)}"/>`);
        html = html.replace(/<meta\s+name=["']apple-mobile-web-app-title["'][^>]*>/i, `<meta name="apple-mobile-web-app-title" content="${escapeHtmlAttr(siteName)}"/>`);
    }

    // Preserve distinct per-page meta descriptions & keywords on subpages for cleaner Google Sitelinks
    if (description) {
        if (pageName === 'index.html' && /<meta\s+name=["']description["'][^>]*>/i.test(html)) {
            html = html.replace(/<meta\s+name=["']description["'][^>]*>/i, `<meta name="description" content="${escapeHtmlAttr(description)}"/>`);
        } else if (!/<meta\s+name=["']description["'][^>]*>/i.test(html)) {
            html = html.replace(/<\/head>/i, `  <meta name="description" content="${escapeHtmlAttr(description)}"/>\n</head>`);
        }
    }

    if (metaKeywords) {
        if (pageName === 'index.html' && /<meta\s+name=["']keywords["'][^>]*>/i.test(html)) {
            html = html.replace(/<meta\s+name=["']keywords["'][^>]*>/i, `<meta name="keywords" content="${escapeHtmlAttr(metaKeywords)}"/>`);
        } else if (!/<meta\s+name=["']keywords["'][^>]*>/i.test(html)) {
            html = html.replace(/<\/head>/i, `  <meta name="keywords" content="${escapeHtmlAttr(metaKeywords)}"/>\n</head>`);
        }
    }

    if (gaId && /^[A-Za-z0-9-]+$/.test(gaId) && !html.includes(gaId)) {
        const gaSnippet = `  <script async src="https://www.googletagmanager.com/gtag/js?id=${gaId}"></script>\n  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');</script>\n</head>`;
        html = html.replace(/<\/head>/i, gaSnippet);
    }

    const gscToken = String(process.env.GOOGLE_SITE_VERIFICATION || gen.googleSiteVerification || '').trim();
    if (gscToken && /^[A-Za-z0-9_-]+$/.test(gscToken) && !html.includes('google-site-verification')) {
        html = html.replace(/<\/head>/i, `  <meta name="google-site-verification" content="${escapeHtmlAttr(gscToken)}"/>\n</head>`);
    }

    if (!/<meta\s+name=["']robots["']/i.test(html)) {
        html = html.replace(/<\/head>/i, `  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"/>\n</head>`);
    }

    // 2. Apply Zero-Blink Page Visibility (Strip disabled page links & sections before sending HTML)
    const disabledPages = ['services', 'about', 'blog', 'careers', 'contact'].filter(p => vis[p] === false);
    disabledPages.forEach(page => {
        // Remove footer <li> wrappers containing a link to this page
        const liPattern = new RegExp(`<li\\b[^>]*>(?:(?!<\\/li>)[\\s\\S])*?href=["']\\/?${page}(?:\\.html)?(?:#[^"']*)?["'](?:(?!<\\/li>)[\\s\\S])*?<\\/li>\\s*`, 'gi');
        html = html.replace(liPattern, '');

        // Remove standalone <a> links/buttons (navbar, mobile drawer, hero, CTAs) pointing to this page
        const linkPattern = new RegExp(`<a\\b[^>]*\\bhref=["']\\/?${page}(?:\\.html)?(?:\\/[^"']*)?(?:#[^"']*)?["'][^>]*>(?:(?!<\\/a>)[\\s\\S])*?<\\/a>\\s*`, 'gi');
        html = html.replace(linkPattern, '');
    });

    // 2b. Sync Social Media Links & Visibility from settings.socials across all pages
    const socials = Array.isArray(config && config.socials) ? config.socials : [];
    if (socials.length > 0) {
        const socialMatchers = {
            linkedin: /linkedin\.com/i,
            x: /(x\.com|twitter\.com)/i,
            instagram: /instagram\.com/i,
            facebook: /facebook\.com/i,
            youtube: /youtube\.com|youtu\.be/i,
            github: /github\.com/i
        };
        html = html.replace(/<a\b([^>]*\bhref=["'])([^"']+)(["'][^>]*)>/gi, (full, pre, href, post) => {
            const match = socials.find(s => {
                const id = String(s.id || '').toLowerCase();
                const rx = socialMatchers[id];
                return rx ? rx.test(href) : false;
            });
            if (!match) return full;
            const nextHref = match.url ? escapeHtmlAttr(match.url) : href;
            if (match.visible === false) {
                return `<a${pre}${nextHref}${post} style="display:none !important;">`;
            }
            return `<a${pre}${nextHref}${post}>`;
        });
    }

    // 2c. Sync Contact Email, Phone/WhatsApp, Address & Campus across all pages & footers
    const contact = (config && config.contact) || {};
    if (contact.email && String(contact.email).trim()) {
        const safeEmail = escapeHtmlAttr(String(contact.email).trim());
        html = html.replace(/mailto:ops@jyotsnatech\.com/gi, `mailto:${safeEmail}`);
        html = html.replace(/ops@jyotsnatech\.com/gi, safeEmail);
    }
    if (contact.phone && String(contact.phone).trim()) {
        const safePhone = escapeHtmlAttr(String(contact.phone).trim());
        const digits = String(contact.phone).replace(/[^+\d]/g, '');
        const waDigits = digits.replace(/^\+/, '');
        html = html.replace(/tel:\+911244893200/gi, `tel:${digits}`);
        html = html.replace(/https:\/\/wa\.me\/911244893200/gi, `https://wa.me/${waDigits}`);
        html = html.replace(/\+91\s*\(0124\)\s*489-3200/g, safePhone);
    }
    if (contact.address && String(contact.address).trim()) {
        const safeAddr = escapeHtmlAttr(String(contact.address).trim());
        html = html.replace(/Office No\. 8\/5, 2nd Floor, BMC Panchadeep Complex, Unit-4, Bhouma Nagar, Bhubaneswar, Odisha 751001, India/g, safeAddr);
    }
    if (contact.campus && String(contact.campus).trim()) {
        const safeCampus = escapeHtmlAttr(String(contact.campus).trim());
        html = html.replace(/BMC Panchadeep Complex, Bhubaneswar/g, safeCampus);
    }

    if (pageName === 'index.html' && vis.blog === false) {
        html = html.replace(/<section\b[^>]*\bid=["']blog["'][^>]*>(?:(?!<\/section>)[\s\S])*?<\/section>\s*/gi, '');
    }

    // 3. Render Dynamic Home Content (Brand Integration, Core Capabilities, About Us Video)
    if (pageName === 'index.html' && config && config.homeContent) {
        const hc = config.homeContent;

        // 3a. Brand Integration Rows (Auto-scroll Left-to-Right when > 6)
        const partnerItems = hc.partners && Array.isArray(hc.partners.items) ? hc.partners.items.filter(p => p && p.name) : [];
        if (partnerItems.length > 0) {
            const palette = [
                { text: 'text-blue-700', hover: 'hover:border-blue-400 hover:bg-blue-50/20' },
                { text: 'text-sky-600', hover: 'hover:border-sky-400 hover:bg-sky-50/20' },
                { text: 'text-amber-600', hover: 'hover:border-amber-400 hover:bg-amber-50/20' },
                { text: 'text-emerald-600', hover: 'hover:border-emerald-400 hover:bg-emerald-50/20' },
                { text: 'text-indigo-600', hover: 'hover:border-indigo-400 hover:bg-indigo-50/20' },
                { text: 'text-purple-600', hover: 'hover:border-purple-400 hover:bg-purple-50/20' }
            ];
            const renderCard = (item, idx) => {
                const c = palette[idx % palette.length];
                return `<div class="w-[calc(50%-0.4375rem)] sm:w-[calc(33.333%-0.6rem)] lg:w-[calc(16.666%-0.73rem)] holo-card card-3d p-5 rounded-2xl bg-slate-50/70 border border-slate-100 flex flex-col items-center justify-center gap-1 ${c.hover} transition-all text-center">
                    <span class="font-extrabold text-lg tracking-wider ${c.text}">${escapeHtmlAttr(item.name)}</span>
                    <span class="text-[10px] text-slate-400 font-bold uppercase">${escapeHtmlAttr(item.subtitle || '')}</span>
                </div>`;
            };

            const cards = partnerItems.map((item, i) => renderCard(item, i)).join('');
            const partnersHtml = `<div class="flex flex-wrap justify-center gap-3.5">${cards}</div>`;
            html = html.replace(/<!-- HOME_PARTNERS_START -->[\s\S]*?<!-- HOME_PARTNERS_END -->/, `<!-- HOME_PARTNERS_START -->\n${partnersHtml}\n<!-- HOME_PARTNERS_END -->`);
        }

        // 3b. Core Technical Capabilities (Centered wrap when > 4, with Emoji/SVG icon & link)
        const pillarItems = hc.pillars && Array.isArray(hc.pillars.items) ? hc.pillars.items.filter(p => p && p.title) : [];
        if (pillarItems.length > 0) {
            const themes = [
                { bg: 'bg-[#F8FAFC]', border: 'border-blue-500/30 hover:border-blue-600', iconBg: 'bg-blue-100 text-blue-600', badge: 'text-blue-600 bg-blue-50 border-blue-200', divider: 'border-slate-200/80', foot: 'text-blue-600', arrow: 'text-blue-500' },
                { bg: 'bg-[#FFFDF7]', border: 'border-amber-400/40 hover:border-amber-500', iconBg: 'bg-amber-100 text-amber-700', badge: 'text-amber-700 bg-amber-50 border-amber-200', divider: 'border-amber-200/80', foot: 'text-amber-600', arrow: 'text-amber-500' },
                { bg: 'bg-[#F8FBFF]', border: 'border-sky-400/40 hover:border-sky-500', iconBg: 'bg-sky-100 text-sky-700', badge: 'text-sky-700 bg-sky-50 border-sky-200', divider: 'border-sky-200/80', foot: 'text-sky-600', arrow: 'text-sky-500' },
                { bg: 'bg-[#F8FCFA]', border: 'border-emerald-400/40 hover:border-emerald-500', iconBg: 'bg-emerald-100 text-emerald-700', badge: 'text-emerald-700 bg-emerald-50 border-emerald-200', divider: 'border-emerald-200/80', foot: 'text-emerald-600', arrow: 'text-emerald-500' }
            ];
            const useCenteredWrap = pillarItems.length > 4;
            const containerClass = useCenteredWrap
                ? 'flex flex-wrap justify-center gap-6'
                : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6';
            const cardWidthClass = useCenteredWrap
                ? 'w-full md:w-[calc(50%-0.75rem)] lg:w-[calc(25%-1.125rem)]'
                : '';

            const cardsHtml = pillarItems.map((item, idx) => {
                const t = themes[idx % themes.length];
                const rawIcon = String(item.icon || '⚡').trim();
                const iconHtml = /^<svg[\s>]/i.test(rawIcon)
                    ? rawIcon.replace(/<svg\b/i, '<svg class="w-7 h-7 shrink-0"')
                    : escapeHtmlAttr(rawIcon);
                const rawHref = (item.link || '').trim();
                const defaultServicePaths = [
                    '/services/email-marketing',
                    '/services/web-development',
                    '/services/php-database',
                    '/services/domain-hosting'
                ];
                const defaultServiceFooters = [
                    'Email Marketing & Delivery Solutions',
                    'Website Design & Development',
                    'PHP & Database Solutions',
                    'Domain & Hosting Management'
                ];
                let href = rawHref
                    .replace(/^\/?index\.html(?:#.*)?$/i, (m) => '/' + (m.includes('#') ? m.slice(m.indexOf('#')) : ''))
                    .replace(/^\/?(about|services|blog|careers|contact)\.html(#.*)?$/i, '/$1$2')
                    .replace(/^\/?services#email-solutions$/i, '/services/email-marketing')
                    .replace(/^\/?services#web-development$/i, '/services/web-development')
                    .replace(/^\/?services#php-database$/i, '/services/php-database')
                    .replace(/^\/?services#infrastructure$/i, '/services/domain-hosting');
                if ((!href || href === '/services') && defaultServicePaths[idx]) {
                    href = defaultServicePaths[idx];
                }
                const genericFooters = new Set(['High-Volume Scale', 'Conversion Focused', 'Custom Engineering', 'Reputation & Trust', 'Email Marketing Solutions', 'Learn More', '']);
                const rawFooter = String(item.footer || '').trim();
                const footerLabel = (genericFooters.has(rawFooter) && defaultServiceFooters[idx]) ? defaultServiceFooters[idx] : (rawFooter || 'Learn More');
                const shortDefaultTitles = new Set(['Email Marketing', 'Website Design', 'PHP & Database', 'Domain & DNS']);
                const rawPillarTitle = String(item.title || '').trim();
                const pillarTitle = (shortDefaultTitles.has(rawPillarTitle) && defaultServiceFooters[idx]) ? defaultServiceFooters[idx] : rawPillarTitle;
                const headingHtml = href
                    ? `<a href="${escapeHtmlAttr(href)}" class="hover:opacity-80 transition-colors">${escapeHtmlAttr(pillarTitle)}</a>`
                    : escapeHtmlAttr(pillarTitle);
                const footerInner = `<span class="text-xs font-bold ${t.foot}">${escapeHtmlAttr(footerLabel)}</span><span class="${t.arrow} font-bold" aria-hidden="true">→</span>`;
                const footerBlock = href
                    ? `<a href="${escapeHtmlAttr(href)}" class="pt-6 mt-6 border-t ${t.divider} flex items-center justify-between hover:opacity-80 transition">${footerInner}</a>`
                    : `<div class="pt-6 mt-6 border-t ${t.divider} flex items-center justify-between">${footerInner}</div>`;

                return `<div class="${cardWidthClass} holo-card card-3d ${t.bg} rounded-3xl p-7 border-2 ${t.border} shadow-sm flex flex-col justify-between hover-lift">
                    <div>
                        <div class="w-14 h-14 rounded-2xl ${t.iconBg} flex items-center justify-center text-2xl font-bold mb-5 shadow-xs overflow-hidden">${iconHtml}</div>
                        <span class="text-[10px] font-bold uppercase tracking-wider ${t.badge} px-2.5 py-1 rounded-full border">${escapeHtmlAttr(item.badge || `Key Pillar 0${idx + 1}`)}</span>
                        <h3 class="text-xl font-bold text-slate-900 mt-3 mb-2">${headingHtml}</h3>
                        <p class="text-xs text-slate-600 leading-relaxed">${escapeHtmlAttr(item.description || '')}</p>
                    </div>
                    ${footerBlock}
                </div>`;
            }).join('');

            html = html.replace(/<!-- HOME_PILLARS_START -->[\s\S]*?<!-- HOME_PILLARS_END -->/, `<!-- HOME_PILLARS_START -->\n<div class="${containerClass}">${cardsHtml}</div>\n<!-- HOME_PILLARS_END -->`);
        }

        // 3c. About Us Home Video (Supports YouTube links + MP4/WebM files, autoplays muted when scrolled into view)
        const videoUrl = String(hc.videoUrl || '').trim();
        if (videoUrl) {
            const ytMatch = videoUrl.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
            if (ytMatch && ytMatch[1]) {
                const ytId = escapeHtmlAttr(ytMatch[1]);
                const aboutMediaHtml = `<div class="relative w-full aspect-video rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-950 border border-blue-200/70 shadow-2xl"><iframe id="about-yt-player" data-yt-id="${ytId}" src="https://www.youtube.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&playsinline=1&rel=0" title="Jyotsnatech Video" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen class="w-full h-full border-0"></iframe></div>`;
                html = html.replace(/<!-- HOME_ABOUT_MEDIA_START -->[\s\S]*?<!-- HOME_ABOUT_MEDIA_END -->/, `<!-- HOME_ABOUT_MEDIA_START -->\n${aboutMediaHtml}\n<!-- HOME_ABOUT_MEDIA_END -->`);

                const reelBodyHtml = `<div class="bg-slate-950 aspect-video w-full"><iframe src="https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0" title="Jyotsnatech Showreel" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen class="w-full h-full border-0"></iframe></div>`;
                html = html.replace(/<!-- HOME_REEL_BODY_START -->[\s\S]*?<!-- HOME_REEL_BODY_END -->/, `<!-- HOME_REEL_BODY_START -->\n${reelBodyHtml}\n<!-- HOME_REEL_BODY_END -->`);
            } else {
                const safeVideoUrl = escapeHtmlAttr(videoUrl);
                const aboutMediaHtml = `<div class="relative w-full aspect-video rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-950 border border-blue-200/70 shadow-2xl"><video id="about-home-video" src="${safeVideoUrl}" autoplay loop muted playsinline controls class="w-full h-full object-cover"></video></div>`;
                html = html.replace(/<!-- HOME_ABOUT_MEDIA_START -->[\s\S]*?<!-- HOME_ABOUT_MEDIA_END -->/, `<!-- HOME_ABOUT_MEDIA_START -->\n${aboutMediaHtml}\n<!-- HOME_ABOUT_MEDIA_END -->`);

                const reelBodyHtml = `<div class="bg-slate-950 flex items-center justify-center"><video src="${safeVideoUrl}" controls playsinline class="w-full max-h-[75vh] object-contain"></video></div>`;
                html = html.replace(/<!-- HOME_REEL_BODY_START -->[\s\S]*?<!-- HOME_REEL_BODY_END -->/, `<!-- HOME_REEL_BODY_START -->\n${reelBodyHtml}\n<!-- HOME_REEL_BODY_END -->`);
            }
        }
    }

    // 4. Render Dynamic Service FAQs (services.html)
    if (pageName === 'services.html' && config && config.serviceContent && config.serviceContent.faq) {
        const faq = config.serviceContent.faq;
        if (Array.isArray(faq.items) && faq.items.length > 0) {
            const faqCards = faq.items.map((f, idx) => `
          <div class="faq-item bg-white/90 border border-slate-200/90 rounded-2xl overflow-hidden">
            <button type="button" aria-expanded="false" aria-controls="faq-ans-${idx + 1}" class="faq-trigger w-full px-6 py-5 flex items-center justify-between text-left gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
              <span class="font-bold text-slate-900 text-sm sm:text-base">${escapeHtmlAttr(f.q || '')}</span>
              <div class="faq-icon w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 shrink-0 transition-transform duration-300" aria-hidden="true">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/></svg>
              </div>
            </button>
            <div id="faq-ans-${idx + 1}" class="faq-content px-6 pb-5 pt-1 text-sm text-slate-600 leading-relaxed border-t border-slate-100 hidden">
              <p>${escapeHtmlAttr(f.a || '')}</p>
            </div>
          </div>`).join('');
            const faqHtml = `<section id="faq" class="relative z-10 py-16 sm:py-24 bg-transparent">
      <div class="max-w-4xl mx-auto px-4 sm:px-8 relative z-10">
        <div class="text-center mb-12">
          ${faq.preheading ? `<div class="site-preheading mb-2"><span class="site-preheading-dot"></span><span class="site-preheading-text">${escapeHtmlAttr(faq.preheading)}</span></div>` : ''}
          <h2 class="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-1">${escapeHtmlAttr(faq.heading || 'Frequently Asked Questions')}</h2>
        </div>
        <div class="space-y-3.5" id="faq-accordion-container">${faqCards}</div>
      </div>
    </section>`;
            html = html.replace(/<!-- SVC_FAQ_START -->[\s\S]*?<!-- SVC_FAQ_END -->/, `<!-- SVC_FAQ_START -->\n${faqHtml}\n<!-- SVC_FAQ_END -->`);
        }
    }

    return html;
}

// Helper to serve HTML with dynamic canonical tags matching current host
function sendHtmlWithDynamicCanonical(req, res, pageName, pageKey) {
    getCachedSiteConfig((err, config) => {
        if (pageKey && !isPageVisible(config, pageKey)) {
            return sendPageUnavailable(res);
        }

        let filePath = path.join(__dirname, 'public', pageName);
        if (!fs.existsSync(filePath)) {
            filePath = path.join(__dirname, pageName);
        }
        if (!fs.existsSync(filePath)) {
            return res.status(404).send('Page Not Found');
        }

        let html = fs.readFileSync(filePath, 'utf8');
        const { baseUrl } = resolveRequestAuthority(req);

        // Update canonical, OG & JSON-LD URLs to current host
        html = html.replace(/https:\/\/jyotsnatech\.com/g, baseUrl);

        const isHiddenUtilityPage = pageName === 'coming-soon.html' || pageName === 'maintenance.html';
        const isLegalPage = pageName === 'privacy-policy.html' || pageName === 'terms-and-conditions.html';
        if (!isHiddenUtilityPage) {
            html = applySiteConfigToHtml(html, pageName, config);
        }

        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        const robotsHeader = isHiddenUtilityPage
            ? 'noindex, nofollow'
            : (isLegalPage ? 'noindex, follow' : 'index, follow');
        res.setHeader('X-Robots-Tag', robotsHeader);
        res.send(html);
    });
}

function escapeHtmlAttr(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

// Clean Extensionless Public Routes + 301 Redirects away from .html
function redirectWithQuery(req, res, targetPath) {
    const qIdx = req.originalUrl.indexOf('?');
    const qs = qIdx !== -1 ? req.originalUrl.slice(qIdx) : '';
    return res.redirect(301, targetPath + qs);
}

app.get('/index.html', (req, res) => redirectWithQuery(req, res, '/'));
app.get('/about.html', (req, res) => redirectWithQuery(req, res, '/about'));
app.get('/services.html', (req, res) => redirectWithQuery(req, res, '/services'));
app.get('/careers.html', (req, res) => redirectWithQuery(req, res, '/careers'));
app.get('/contact.html', (req, res) => redirectWithQuery(req, res, '/contact'));
app.get('/blog.html', (req, res) => redirectWithQuery(req, res, '/blog'));
app.get('/privacy-policy.html', (req, res) => redirectWithQuery(req, res, '/privacy-policy'));
app.get(['/privacy.html', '/privacy'], (req, res) => redirectWithQuery(req, res, '/privacy-policy'));
app.get(['/terms-and-conditions.html', '/terms.html', '/terms'], (req, res) => redirectWithQuery(req, res, '/terms-and-conditions'));
app.get('/service-email-marketing.html', (req, res) => redirectWithQuery(req, res, '/services/email-marketing'));
app.get('/service-web-development.html', (req, res) => redirectWithQuery(req, res, '/services/web-development'));
app.get('/service-php-database.html', (req, res) => redirectWithQuery(req, res, '/services/php-database'));
app.get('/service-domain-hosting.html', (req, res) => redirectWithQuery(req, res, '/services/domain-hosting'));

app.get('/', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'index.html'));
app.get('/about', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'about.html', 'about'));
app.get('/services', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'services.html', 'services'));
app.get('/services/email-marketing', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'service-email-marketing.html', 'services'));
app.get('/services/web-development', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'service-web-development.html', 'services'));
app.get('/services/php-database', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'service-php-database.html', 'services'));
app.get('/services/domain-hosting', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'service-domain-hosting.html', 'services'));
app.get('/careers', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'careers.html', 'careers'));
app.get('/contact', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'contact.html', 'contact'));
app.get('/privacy-policy', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'privacy-policy.html'));
app.get('/terms-and-conditions', (req, res) => sendHtmlWithDynamicCanonical(req, res, 'terms-and-conditions.html'));
app.get('/blog', (req, res) => {
    getCachedSiteConfig((err, config) => {
        if (!isPageVisible(config, 'blog')) {
            return sendPageUnavailable(res);
        }
        if (req.query.article) {
            return res.redirect(301, `/blog/${encodeURIComponent(req.query.article)}`);
        }
        sendHtmlWithDynamicCanonical(req, res, 'blog.html', 'blog');
    });
});

// SEO-Friendly Individual Blog Article Route (/blog/:slug) with Server-Rendered SEO, OpenGraph & Article Schema
app.get('/blog/:slug', (req, res) => {
    getCachedSiteConfig((cfgErr, config) => {
        if (!isPageVisible(config, 'blog')) {
            return sendPageUnavailable(res);
        }
        const slug = req.params.slug;
        db.get('SELECT * FROM blog_posts WHERE slug = ? AND published = 1', [slug], (err, post) => {
            if (err) {
                return res.status(500).send('Unable to load article');
            }
            let templatePath = path.join(__dirname, 'public', 'article.html');
            if (!fs.existsSync(templatePath)) {
                templatePath = path.join(__dirname, 'article.html');
            }
            if (!post || !fs.existsSync(templatePath)) {
                return res.status(404).send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>Article Not Found | Jyotsnatech</title><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#F8FBFF;color:#1e293b;margin:0;"><div style="max-width:460px;background:#fff;padding:32px;border-radius:20px;border:1px solid #e2e8f0;text-align:center;"><h1 style="margin:0 0 12px;font-size:24px;">Article Not Found</h1><p style="margin:0 0 20px;color:#475569;font-size:14px;">The requested article could not be found or has not been published yet.</p><a href="/blog" style="display:inline-block;padding:10px 22px;background:#3e55b1;color:#fff;text-decoration:none;border-radius:12px;font-size:13px;font-weight:600;">Browse Insights</a></div></body></html>`);
            }

            const { baseUrl } = resolveRequestAuthority(req);
            const articleUrl = `${baseUrl}/blog/${encodeURIComponent(post.slug)}`;
            const rawImage = post.image_url ? (post.image_url.startsWith('http') ? post.image_url : `${baseUrl}${post.image_url.startsWith('/') ? '' : '/'}${post.image_url}`) : `${baseUrl}/logo.webp`;
            const publishedIso = post.created_at ? new Date(post.created_at.replace(' ', 'T') + 'Z').toISOString() : '';

            const articleSchema = {
                '@context': 'https://schema.org',
                '@type': 'Article',
                headline: post.title,
                description: post.excerpt || '',
                image: [rawImage],
                datePublished: publishedIso || undefined,
                author: post.author ? { '@type': 'Person', name: post.author } : { '@type': 'Organization', name: 'Jyotsnatech Digitalventure' },
                publisher: { '@type': 'Organization', name: 'Jyotsnatech Digitalventure', logo: { '@type': 'ImageObject', url: `${baseUrl}/logo.webp` } },
                mainEntityOfPage: { '@type': 'WebPage', '@id': articleUrl }
            };
            const breadcrumbSchema = {
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
                    { '@type': 'ListItem', position: 2, name: 'Blog', item: `${baseUrl}/blog` },
                    { '@type': 'ListItem', position: 3, name: post.title, item: articleUrl }
                ]
            };

            let html = fs.readFileSync(templatePath, 'utf8');
            html = html
                .replace(/__ARTICLE_TITLE__/g, escapeHtmlAttr(post.title))
                .replace(/__ARTICLE_DESC__/g, escapeHtmlAttr(post.excerpt || post.title))
                .replace(/__ARTICLE_URL__/g, escapeHtmlAttr(articleUrl))
                .replace(/__ARTICLE_IMAGE__/g, escapeHtmlAttr(rawImage))
                .replace(/__ARTICLE_TAG__/g, escapeHtmlAttr(post.tag || 'Insights'))
                .replace(/__ARTICLE_AUTHOR__/g, escapeHtmlAttr(post.author || 'Jyotsnatech'))
                .replace(/__ARTICLE_READTIME__/g, escapeHtmlAttr(post.read_time || ''))
                .replace(/__ARTICLE_DATE__/g, escapeHtmlAttr(post.created_at ? new Date(post.created_at.replace(' ', 'T') + 'Z').toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : ''))
                .replace('__ARTICLE_BODY__', post.content || '')
                .replace('__ARTICLE_JSON_LD__', JSON.stringify([articleSchema, breadcrumbSchema]).replace(/<\/script/gi, '<\\/script'));

            html = applySiteConfigToHtml(html, 'article.html', config);

            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('X-Robots-Tag', 'index, follow');
            res.send(html);
        });
    });
});
app.get(['/coming-soon', '/coming-soon.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'coming-soon.html'));
app.get(['/maintenance', '/maintenance.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'maintenance.html'));

function resolveRequestAuthority(req) {
    const protocol = (req.headers['x-forwarded-proto'] && String(req.headers['x-forwarded-proto']).split(',')[0].trim()) || req.protocol || 'https';
    const rawHost = String(req.get('host') || 'jyotsnatech.com').trim().replace(/^www\./i, '');
    const baseUrl = `${protocol}://${rawHost}`;
    const hostWithoutPort = rawHost.split(':')[0].toLowerCase();
    const isValidFqdn = Boolean(
        hostWithoutPort &&
        hostWithoutPort !== 'localhost' &&
        !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostWithoutPort) &&
        hostWithoutPort.includes('.')
    );
    const publisherDomain = isValidFqdn ? hostWithoutPort : 'jyotsnatech.com';
    return { baseUrl, publisherDomain };
}

// Machine-readable site summary for LLMs (https://llmstxt.org/)
app.get('/llms.txt', (req, res) => {
    const { baseUrl } = resolveRequestAuthority(req);
    const md = [
        '# Jyotsnatech Digitalventure',
        '',
        '> Strategic email marketing, dedicated SMTP infrastructure, email deliverability engineering, custom web design & development, PHP & database architecture, and managed domain & hosting solutions.',
        '',
        '## Core Pages',
        '',
        `- [Home](${baseUrl}/): Overview of Jyotsnatech Digitalventure engineering capabilities, service pillars, client outcomes, and latest articles.`,
        `- [Services](${baseUrl}/services): Complete catalog of Email Marketing & Delivery Solutions, Website Design & Development, PHP & Database Solutions, and Domain & Hosting Management.`,
        `- [Email Marketing & Delivery Solutions](${baseUrl}/services/email-marketing): Bulk email marketing, SMTP relay infrastructure, automation workflows, SPF/DKIM/DMARC authentication, dedicated IP rotation, and analytics.`,
        `- [Website Design & Development](${baseUrl}/services/web-development): Custom responsive business websites engineered for speed, accessibility, conversion, and search visibility.`,
        `- [PHP & Database Solutions](${baseUrl}/services/php-database): Custom PHP backend development, relational database architecture, administrative portals, and web application integrations.`,
        `- [Domain & Hosting Management](${baseUrl}/services/domain-hosting): Domain registration, DNS zone configuration, managed website hosting, SSL certificates, and ongoing technical care.`,
        `- [About Us](${baseUrl}/about): Company leadership, mission, engineering culture, and client reviews.`,
        `- [Blog & Insights](${baseUrl}/blog): Technical guides covering SPF, DKIM, DMARC, IP warm-up, SMTP infrastructure, and web engineering.`,
        `- [Careers](${baseUrl}/careers): Open positions and application form for engineering, deliverability, and digital marketing roles.`,
        `- [Contact Us](${baseUrl}/contact): Business project enquiry form, office locations, and direct contact channels.`,
        '',
        '## Interactive Actions & Discovery',
        '',
        `- [ARD Manifest](${baseUrl}/.well-known/ard.json): Agentic Resource Discovery (ARD) manifest listing machine-readable resources and interactive tools.`,
        `- [XML Sitemap](${baseUrl}/sitemap.xml): Live index of public pages and published blog articles.`,
        `- [Privacy Policy](${baseUrl}/privacy-policy): Data handling, subscriber privacy, and security commitments.`,
        `- [Terms & Conditions](${baseUrl}/terms-and-conditions): Terms governing services and platform usage.`,
        ''
    ].join('\n');
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(md);
});

// Agentic Resource Discovery (ARD) v0.91 manifest (https://agenticresourcediscovery.org/spec/)
app.get('/.well-known/ard.json', (req, res) => {
    const { baseUrl, publisherDomain } = resolveRequestAuthority(req);
    const manifest = {
        entries: [
            {
                identifier: `urn:air:${publisherDomain}:catalog:services`,
                displayName: 'Jyotsnatech Services Catalog',
                type: 'application/ai-catalog+json',
                url: `${baseUrl}/services`,
                representativeQueries: [
                    'What email marketing and SMTP infrastructure services does Jyotsnatech offer?',
                    'Show web development, PHP, database, and domain hosting solutions',
                    'List email deliverability and SPF DKIM DMARC services'
                ]
            },
            {
                identifier: `urn:air:${publisherDomain}:tools:project-enquiry`,
                displayName: 'Project Enquiry & Technical Consultation Form',
                type: 'application/ai-catalog+json',
                url: `${baseUrl}/contact`,
                representativeQueries: [
                    'Contact Jyotsnatech Digitalventure for a project proposal',
                    'Submit an email deliverability or web engineering enquiry',
                    'Request a quote or schedule a consultation'
                ]
            },
            {
                identifier: `urn:air:${publisherDomain}:docs:technical-blog`,
                displayName: 'Email Deliverability & Engineering Blog',
                type: 'application/ai-catalog+json',
                url: `${baseUrl}/blog`,
                representativeQueries: [
                    'Read articles about email deliverability, SPF, DKIM, and DMARC',
                    'Subscribe to Jyotsnatech technical guides and updates'
                ]
            },
            {
                identifier: `urn:air:${publisherDomain}:tools:careers-application`,
                displayName: 'Careers & Job Openings Application',
                type: 'application/ai-catalog+json',
                url: `${baseUrl}/careers`,
                representativeQueries: [
                    'View open job positions at Jyotsnatech Digitalventure',
                    'Apply for engineering or digital marketing roles'
                ]
            },
            {
                identifier: `urn:air:${publisherDomain}:docs:llms-txt`,
                displayName: 'Jyotsnatech LLMs Site Summary',
                type: 'text/markdown',
                url: `${baseUrl}/llms.txt`,
                representativeQueries: [
                    'Get a concise Markdown overview of Jyotsnatech pages and capabilities',
                    'Discover primary documentation links on jyotsnatech.com'
                ]
            }
        ]
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json(manifest);
});

// Dynamic robots.txt pointing to active domain sitemap
app.get('/robots.txt', (req, res) => {
    const { baseUrl } = resolveRequestAuthority(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(`User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

function escapeXml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function getPublicFileLastMod(fileName) {
    try {
        const fp = path.join(__dirname, 'public', fileName);
        if (fs.existsSync(fp)) {
            return fs.statSync(fp).mtime.toISOString().slice(0, 10);
        }
    } catch (_) {}
    return '';
}

function collectSitemapData(config, baseUrl, callback) {
    const pages = [
        { section: 'core', title: 'Home', desc: 'Overview of Jyotsnatech capabilities, service pillars, client outcomes, and technical insights.', path: '', file: 'index.html', priority: '1.0', changefreq: 'weekly' }
    ];

    if (isPageVisible(config, 'services')) {
        pages.push(
            { section: 'core', title: 'Services Overview', desc: 'Complete catalog across email marketing, web engineering, PHP/databases, and infrastructure.', path: 'services', file: 'services.html', priority: '0.95', changefreq: 'weekly' },
            { section: 'services', title: 'Email Marketing & Delivery Solutions', desc: 'Bulk campaigns, dedicated SMTP relays, automation, SPF/DKIM/DMARC, and inbox placement.', path: 'services/email-marketing', file: 'service-email-marketing.html', priority: '0.9', changefreq: 'weekly' },
            { section: 'services', title: 'Website Design & Development', desc: 'Custom responsive websites engineered for speed, accessibility, and search visibility.', path: 'services/web-development', file: 'service-web-development.html', priority: '0.9', changefreq: 'weekly' },
            { section: 'services', title: 'PHP & Database Solutions', desc: 'Custom PHP backends, relational schema design, APIs, and administrative portals.', path: 'services/php-database', file: 'service-php-database.html', priority: '0.9', changefreq: 'weekly' },
            { section: 'services', title: 'Domain & Hosting Management', desc: 'DNS zone setup, SSL/TLS encryption, server tuning, and ongoing technical support.', path: 'services/domain-hosting', file: 'service-domain-hosting.html', priority: '0.9', changefreq: 'weekly' }
        );
    }
    if (isPageVisible(config, 'careers')) {
        pages.push({ section: 'core', title: 'Careers', desc: 'Open roles across email infrastructure, web engineering, and digital marketing.', path: 'careers', file: 'careers.html', priority: '0.85', changefreq: 'weekly' });
    }
    if (isPageVisible(config, 'about')) {
        pages.push({ section: 'core', title: 'About Us', desc: 'Leadership team, engineering culture, company mission, and verified client testimonials.', path: 'about', file: 'about.html', priority: '0.8', changefreq: 'monthly' });
    }
    if (isPageVisible(config, 'blog')) {
        pages.push({ section: 'core', title: 'Blog & Insights', desc: 'Technical articles covering email deliverability, DNS security, SMTP, and web engineering.', path: 'blog', file: 'blog.html', priority: '0.85', changefreq: 'weekly' });
    }
    if (isPageVisible(config, 'contact')) {
        pages.push({ section: 'core', title: 'Contact Us', desc: 'Request a proposal, message our team, or find office contact details.', path: 'contact', file: 'contact.html', priority: '0.85', changefreq: 'monthly' });
    }
    pages.push(
        { section: 'legal', title: 'Privacy Policy', desc: 'Data handling practices, subscriber privacy standards, and compliance commitments.', path: 'privacy-policy', file: 'privacy-policy.html', priority: '0.5', changefreq: 'yearly' },
        { section: 'legal', title: 'Terms & Conditions', desc: 'Service terms, usage policies, and operational agreements.', path: 'terms-and-conditions', file: 'terms-and-conditions.html', priority: '0.5', changefreq: 'yearly' }
    );

    const normalizedPages = pages.map(entry => ({
        ...entry,
        loc: entry.path ? `${baseUrl}/${entry.path}` : `${baseUrl}/`,
        lastmod: getPublicFileLastMod(entry.file)
    }));

    if (!isPageVisible(config, 'blog')) {
        return callback(normalizedPages, []);
    }

    db.all('SELECT slug, title, excerpt, created_at FROM blog_posts WHERE published = 1 ORDER BY created_at DESC', (err, rows) => {
        const articles = (!err && Array.isArray(rows))
            ? rows.map(item => ({
                title: item.title || item.slug,
                excerpt: item.excerpt || '',
                loc: `${baseUrl}/blog/${encodeURIComponent(item.slug)}`,
                lastmod: item.created_at ? String(item.created_at).slice(0, 10) : '',
                priority: '0.7',
                changefreq: 'monthly'
            }))
            : [];
        callback(normalizedPages, articles);
    });
}

app.get('/sitemap.html', (req, res) => redirectWithQuery(req, res, '/sitemap'));

// Human-friendly HTML Sitemap endpoint (/sitemap)
app.get('/sitemap', (req, res) => {
    getCachedSiteConfig((cfgErr, config) => {
        const { baseUrl } = resolveRequestAuthority(req);
        collectSitemapData(config, baseUrl, (pages, articles) => {
            const gen = (config && config.general) || {};
            const siteName = (gen.siteName || '').trim() || 'Jyotsnatech';
            const corePages = pages.filter(p => p.section === 'core');
            const servicePages = pages.filter(p => p.section === 'services');
            const legalPages = pages.filter(p => p.section === 'legal');
            const totalUrls = pages.length + articles.length;

            const renderCards = (items, badgeText, badgeClass) => items.map(item => `
              <a href="${escapeHtmlAttr(item.loc)}" class="holo-card block bg-white/95 rounded-2xl border border-slate-200/90 hover:border-blue-400 p-5 shadow-xs hover:shadow-md transition-all group">
                <div class="flex items-center justify-between gap-2 mb-2">
                  <span class="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${badgeClass}">${escapeHtmlAttr(badgeText)}</span>
                  ${item.lastmod ? `<span class="text-[11px] font-mono text-slate-400">${escapeHtmlAttr(item.lastmod)}</span>` : ''}
                </div>
                <h3 class="text-base font-extrabold text-slate-900 group-hover:text-blue-600 transition-colors mb-1">${escapeHtmlAttr(item.title)}</h3>
                ${item.desc ? `<p class="text-xs text-slate-600 leading-relaxed mb-2.5">${escapeHtmlAttr(item.desc)}</p>` : ''}
                <span class="text-[11px] font-mono text-blue-600 break-all">${escapeHtmlAttr(item.loc)}</span>
              </a>
            `).join('');

            const articleCards = articles.length > 0
                ? articles.map(a => `
                  <a href="${escapeHtmlAttr(a.loc)}" class="holo-card block bg-white/95 rounded-2xl border border-slate-200/90 hover:border-sky-400 p-5 shadow-xs hover:shadow-md transition-all group">
                    <div class="flex items-center justify-between gap-2 mb-2">
                      <span class="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border bg-sky-50 text-sky-700 border-sky-200">Article</span>
                      ${a.lastmod ? `<span class="text-[11px] font-mono text-slate-400">${escapeHtmlAttr(a.lastmod)}</span>` : ''}
                    </div>
                    <h3 class="text-base font-extrabold text-slate-900 group-hover:text-blue-600 transition-colors mb-1">${escapeHtmlAttr(a.title)}</h3>
                    ${a.excerpt ? `<p class="text-xs text-slate-600 leading-relaxed mb-2.5">${escapeHtmlAttr(a.excerpt)}</p>` : ''}
                    <span class="text-[11px] font-mono text-blue-600 break-all">${escapeHtmlAttr(a.loc)}</span>
                  </a>
                `).join('')
                : `<div class="col-span-full rounded-2xl border border-slate-200 bg-white/90 p-5 text-xs text-slate-600">Browse published articles on <a href="/blog" class="font-bold text-blue-600 hover:underline">/blog</a>.</div>`;

            const html = `<!DOCTYPE html>
<html class="scroll-smooth" lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Sitemap Directory (Admin) — ${escapeHtmlAttr(siteName)}</title>
  <meta name="description" content="Visual sitemap overview of ${escapeHtmlAttr(siteName)} indexed pages, standalone engineering services, technical blog articles, and XML feeds."/>
  <meta name="robots" content="noindex, nofollow"/>
  <link rel="canonical" href="${escapeHtmlAttr(baseUrl + '/sitemap')}"/>
  <meta property="og:site_name" content="${escapeHtmlAttr(siteName)}"/>
  <meta name="application-name" content="${escapeHtmlAttr(siteName)}"/>
  <link rel="icon" type="image/png" sizes="48x48" href="/icon-48.png?v=3"/>
  <link rel="icon" type="image/png" sizes="96x96" href="/icon-96.png?v=3"/>
  <link rel="manifest" href="/site.webmanifest"/>
  <link rel="stylesheet" href="/css/app.min.css?v=20261207_v9"/>
</head>
<body class="font-sans text-slate-800 bg-[#FAF9F5] antialiased selection:bg-blue-600 selection:text-white svc-float-stage">
  <main id="main-content" class="w-full max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
    <nav aria-label="Breadcrumb" class="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-center">
      <a href="/admin/dashboard" class="text-blue-600 hover:text-indigo-600 font-bold">Admin Panel</a>
      <span class="mx-2 text-slate-300" aria-hidden="true">//</span>
      <span class="text-slate-600">Sitemap Directory</span>
    </nav>

    <header class="holo-card bg-white/95 rounded-3xl border border-blue-200/80 shadow-xl p-6 sm:p-10">
      <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
        <span class="px-3 py-1 rounded-full text-xs font-mono font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200/80">${escapeHtmlAttr(siteName)} // Admin Sitemap</span>
        <span class="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">${totalUrls} Indexed URLs</span>
      </div>
      <h1 class="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-2.5">Website Sitemap</h1>
      <p class="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">Structured backend directory of all public pages, service overviews, published articles, and crawler feeds on ${escapeHtmlAttr(siteName)}.</p>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <a href="/sitemap.xml" class="holo-btn-primary px-5 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-2"><span>XML Sitemap</span><span aria-hidden="true">↗</span></a>
          <a href="/robots.txt" class="holo-btn-secondary px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border border-slate-300 text-slate-700 inline-flex items-center gap-2"><span>robots.txt</span></a>
          <a href="/llms.txt" class="holo-btn-secondary px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border border-slate-300 text-slate-700 inline-flex items-center gap-2"><span>llms.txt</span></a>
        </div>
        <a href="/admin/dashboard" class="text-xs font-bold text-blue-600 hover:underline">← Back to Admin Dashboard</a>
      </div>
    </header>

    <section aria-labelledby="sitemap-core-heading" class="space-y-4">
      <h2 id="sitemap-core-heading" class="text-lg sm:text-xl font-extrabold text-slate-900">Main Website Pages</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${renderCards(corePages, 'Core Page', 'bg-blue-50 text-blue-700 border-blue-200')}
      </div>
    </section>

    ${servicePages.length > 0 ? `
    <section aria-labelledby="sitemap-svc-heading" class="space-y-4">
      <h2 id="sitemap-svc-heading" class="text-lg sm:text-xl font-extrabold text-slate-900">Service Overview Pages</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${renderCards(servicePages, 'Service', 'bg-indigo-50 text-indigo-700 border-indigo-200')}
      </div>
    </section>` : ''}

    ${isPageVisible(config, 'blog') ? `
    <section aria-labelledby="sitemap-blog-heading" class="space-y-4">
      <h2 id="sitemap-blog-heading" class="text-lg sm:text-xl font-extrabold text-slate-900">Published Blog Articles (${articles.length})</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${articleCards}
      </div>
    </section>` : ''}

    <section aria-labelledby="sitemap-legal-heading" class="space-y-4">
      <h2 id="sitemap-legal-heading" class="text-lg sm:text-xl font-extrabold text-slate-900">Legal &amp; Compliance</h2>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${renderCards(legalPages, 'Legal', 'bg-slate-100 text-slate-700 border-slate-200')}
      </div>
    </section>
  </main>
</body>
</html>`;

            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('X-Robots-Tag', 'noindex, nofollow');
            res.send(html);
        });
    });
});

// Pure Sitemaps 0.9 XML endpoint for Google Search Console and crawlers
app.get('/sitemap.xml', (req, res) => {
    getCachedSiteConfig((cfgErr, config) => {
        const { baseUrl } = resolveRequestAuthority(req);
        collectSitemapData(config, baseUrl, (pages, articles) => {
            let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
            xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

            pages.filter(entry => entry.section !== 'legal').forEach(entry => {
                const lastmodTag = entry.lastmod ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : '';
                xml += `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmodTag}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>\n`;
            });

            articles.forEach(item => {
                const lastmodTag = item.lastmod ? `\n    <lastmod>${escapeXml(item.lastmod)}</lastmod>` : '';
                xml += `  <url>\n    <loc>${escapeXml(item.loc)}</loc>${lastmodTag}\n    <changefreq>${item.changefreq}</changefreq>\n    <priority>${item.priority}</priority>\n  </url>\n`;
            });

            xml += `</urlset>`;
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.setHeader('X-Robots-Tag', 'index, follow');
            res.send(xml);
        });
    });
});

// Favicon routes (cacheable for Googlebot-Image while refreshing daily; ?v= handles immediate busting)
app.get(['/favicon.ico', '/favicon.png'], (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate');
    const targetFile = req.path.endsWith('.ico') ? 'favicon.ico' : 'favicon.png';
    const iconPath = path.join(__dirname, 'public', targetFile);
    if (fs.existsSync(iconPath)) {
        return res.sendFile(iconPath);
    }
    const fallbackPath = path.join(__dirname, 'public', 'favicon.png');
    if (fs.existsSync(fallbackPath)) {
        return res.sendFile(fallbackPath);
    }
    res.status(404).end();
});

// Admin Panel Routes
app.get('/admin', (req, res) => res.redirect('/admin/login'));
app.get(['/admin/login', '/admin/login.html'], (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(__dirname, 'public', 'admin', 'login.html'));
});
app.get(['/admin/dashboard', '/admin/dashboard.html'], (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(__dirname, 'public', 'admin', 'dashboard.html'));
});

// Mount API Routes
const { router: authRoutes } = require('./routes/auth');
const apiRoutes = require('./routes/api');

app.use('/api/admin', authRoutes);
app.use('/api', apiRoutes);

// Static Asset Serving from public/ (and root directory for compatibility)
const staticCacheOptions = {
    maxAge: '365d',
    etag: true,
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }
        if (filePath.endsWith('sw.js') && filePath.includes('admin')) {
            res.setHeader('Service-Worker-Allowed', '/admin/');
        }
        if (filePath.endsWith('.html') || filePath.includes('admin')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        } else if (/favicon|icon-(48|96|144|192|512)\.png/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate');
        } else if (/\.(png|jpe?g|webp|gif|svg|ico|woff2?|css|js)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            res.setHeader('Expires', new Date(Date.now() + 31536000000).toUTCString());
        }
    }
};
app.use('/uploads', express.static(storage.uploadsDir, staticCacheOptions));
app.use(express.static(path.join(__dirname, 'public'), staticCacheOptions));
app.use(express.static(__dirname, staticCacheOptions));

// Global error handling middleware
app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ success: false, error: 'Invalid JSON payload' });
    }
    console.error('Server error:', err.message || err);
    res.status(500).json({ success: false, error: 'Internal server error' });
});

// Start Server
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`🚀 Jyotsnatech Node.js Server listening on http://localhost:${PORT}`);
        console.log(`🛡️  Admin Control Panel: http://localhost:${PORT}/admin/login`);
    });
}

module.exports = app;
