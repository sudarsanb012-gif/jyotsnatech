const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const compression = require('compression');
require('dotenv').config();
const db = require('./db');

process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err.stack || err);
});
process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Rejection:', reason);
});

const app = express();
const PORT = process.env.PORT || 3000;

// Core Middleware
app.use(compression());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(cookieParser());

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
    const settingsPath = path.join(__dirname, 'settings.json');
    if (fs.existsSync(settingsPath)) {
        try {
            fileSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
        } catch (_) {}
    }

    db.all("SELECT key, value FROM settings WHERE key IN ('general', 'pageVisibility', 'homeContent', 'serviceContent')", (err, rows) => {
        try {
            const merged = {
                general: { ...(fileSettings.general || {}) },
                pageVisibility: {
                    services: true,
                    about: true,
                    blog: true,
                    contact: true,
                    ...(fileSettings.pageVisibility || {})
                },
                homeContent: { ...(fileSettings.homeContent || {}) },
                serviceContent: fileSettings.serviceContent || null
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
                        }
                    } catch (_) {}
                });
            }

            cachedSiteConfig = merged;
            lastConfigCacheTime = Date.now();
            callback(null, merged);
        } catch (e) {
            callback(e, { general: {}, pageVisibility: { services: true, about: true, blog: true, contact: true }, homeContent: {} });
        }
    });
}

function isPageVisible(config, pageKey) {
    return !(config && config.pageVisibility && config.pageVisibility[pageKey] === false);
}

function sendPageUnavailable(res) {
    return res.status(404).send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>Page Unavailable | Jyotsna Tech</title><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#F8FBFF;color:#1e293b;margin:0;padding:20px;"><div style="max-width:460px;width:100%;background:#fff;padding:36px 32px;border-radius:20px;border:1px solid #e2e8f0;text-align:center;box-shadow:0 20px 40px -15px rgba(15,23,42,0.08);"><h1 style="margin:0 0 12px;font-size:24px;font-weight:800;color:#0f172a;">Page Unavailable</h1><p style="margin:0 0 22px;color:#475569;font-size:14px;line-height:1.6;">This page is currently unavailable or hidden by the site administrator.</p><a href="/" style="display:inline-block;padding:11px 24px;background:#2563eb;color:#fff;text-decoration:none;border-radius:12px;font-size:13px;font-weight:700;">Return to Home</a></div></body></html>`);
}

app.use((req, res, next) => {
    // 1. FAST-PATH: Immediately pass through all admin, api, static files, previews, and non-GET requests without touching DB
    const isAdmin = req.path.startsWith('/admin') || req.path.startsWith('/api/admin');
    const isApi = req.path.startsWith('/api');
    const isStatic = req.path.match(/\.(css|js|png|jpg|jpeg|gif|svg|mp4|webm|webp|ico|txt|xml|woff|woff2|map)$/i) || req.path.startsWith('/uploads/');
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

function applySiteConfigToHtml(html, pageName, config) {
    const gen = (config && config.general) || {};
    const vis = (config && config.pageVisibility) || {};

    // 1. Apply General Configuration (Site Name, Tagline, Meta Description, Meta Keywords, Analytics)
    const siteName = (gen.siteName || '').trim();
    const tagline = (gen.tagline || '').trim();
    const description = (gen.description || '').trim();
    const metaKeywords = (gen.metaKeywords || '').trim();
    const gaId = (gen.googleAnalyticsId || '').trim();

    if (siteName) {
        if (pageName === 'index.html') {
            const fullTitle = tagline ? `${siteName} — ${tagline}` : siteName;
            html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(fullTitle)}</title>`);
        } else {
            html = html.replace(/<title>([\s\S]*?)<\/title>/i, (m, inner) => {
                const updatedInner = inner.replace(/Jyotsna Tech/gi, siteName);
                return `<title>${updatedInner}</title>`;
            });
        }
    }

    if (description) {
        if (/<meta\s+name=["']description["'][^>]*>/i.test(html)) {
            html = html.replace(/<meta\s+name=["']description["'][^>]*>/i, `<meta name="description" content="${escapeHtmlAttr(description)}"/>`);
        } else {
            html = html.replace(/<\/head>/i, `  <meta name="description" content="${escapeHtmlAttr(description)}"/>\n</head>`);
        }
    }

    if (metaKeywords) {
        if (/<meta\s+name=["']keywords["'][^>]*>/i.test(html)) {
            html = html.replace(/<meta\s+name=["']keywords["'][^>]*>/i, `<meta name="keywords" content="${escapeHtmlAttr(metaKeywords)}"/>`);
        } else {
            html = html.replace(/<\/head>/i, `  <meta name="keywords" content="${escapeHtmlAttr(metaKeywords)}"/>\n</head>`);
        }
    }

    if (gaId && /^[A-Za-z0-9-]+$/.test(gaId) && !html.includes(gaId)) {
        const gaSnippet = `  <script async src="https://www.googletagmanager.com/gtag/js?id=${gaId}"></script>\n  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');</script>\n</head>`;
        html = html.replace(/<\/head>/i, gaSnippet);
    }

    // 2. Apply Zero-Blink Page Visibility (Strip disabled page links & sections before sending HTML)
    const disabledPages = ['services', 'about', 'blog', 'contact'].filter(p => vis[p] === false);
    disabledPages.forEach(page => {
        // Remove footer <li> wrappers containing a link to this page
        const liPattern = new RegExp(`<li\\b[^>]*>(?:(?!<\\/li>)[\\s\\S])*?href=["']\\/?${page}(?:\\.html)?(?:#[^"']*)?["'](?:(?!<\\/li>)[\\s\\S])*?<\\/li>\\s*`, 'gi');
        html = html.replace(liPattern, '');

        // Remove standalone <a> links/buttons (navbar, mobile drawer, hero, CTAs) pointing to this page
        const linkPattern = new RegExp(`<a\\b[^>]*\\bhref=["']\\/?${page}(?:\\.html)?(?:#[^"']*)?["'][^>]*>(?:(?!<\\/a>)[\\s\\S])*?<\\/a>\\s*`, 'gi');
        html = html.replace(linkPattern, '');
    });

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
                const href = (item.link || '').trim();
                const footerInner = `<span class="text-xs font-bold ${t.foot}">${escapeHtmlAttr(item.footer || 'Learn More')}</span><span class="${t.arrow} font-bold">→</span>`;
                const footerBlock = href
                    ? `<a href="${escapeHtmlAttr(href)}" class="pt-6 mt-6 border-t ${t.divider} flex items-center justify-between hover:opacity-80 transition">${footerInner}</a>`
                    : `<div class="pt-6 mt-6 border-t ${t.divider} flex items-center justify-between">${footerInner}</div>`;

                return `<div class="${cardWidthClass} holo-card card-3d ${t.bg} rounded-3xl p-7 border-2 ${t.border} shadow-sm flex flex-col justify-between hover-lift">
                    <div>
                        <div class="w-14 h-14 rounded-2xl ${t.iconBg} flex items-center justify-center text-2xl font-bold mb-5 shadow-xs overflow-hidden">${iconHtml}</div>
                        <span class="text-[10px] font-bold uppercase tracking-wider ${t.badge} px-2.5 py-1 rounded-full border">${escapeHtmlAttr(item.badge || `Key Pillar 0${idx + 1}`)}</span>
                        <h3 class="text-xl font-bold text-slate-900 mt-3 mb-2">${escapeHtmlAttr(item.title)}</h3>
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
                const aboutMediaHtml = `<div class="relative w-full aspect-video rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-950 border border-blue-200/70 shadow-2xl"><iframe id="about-yt-player" data-yt-id="${ytId}" src="https://www.youtube.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&playsinline=1&rel=0" title="Jyotsna Tech Video" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen class="w-full h-full border-0"></iframe></div>`;
                html = html.replace(/<!-- HOME_ABOUT_MEDIA_START -->[\s\S]*?<!-- HOME_ABOUT_MEDIA_END -->/, `<!-- HOME_ABOUT_MEDIA_START -->\n${aboutMediaHtml}\n<!-- HOME_ABOUT_MEDIA_END -->`);

                const reelBodyHtml = `<div class="bg-slate-950 aspect-video w-full"><iframe src="https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0" title="Jyotsna Tech Showreel" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen class="w-full h-full border-0"></iframe></div>`;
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

    // 4. Render Dynamic Service Content (services.html)
    if (pageName === 'services.html' && config && config.serviceContent) {
        const sc = config.serviceContent;
        const renderSvcCards = (items) => {
            const list = Array.isArray(items) ? items.filter(c => c && c.title) : [];
            if (!list.length) return '';
            const cardThemes = [
                { bg: 'bg-[#F8FAFC]', border: 'border-blue-500/30 hover:border-blue-600', iconBg: 'bg-blue-100 text-blue-600', badge: 'text-blue-600 bg-blue-50 border-blue-200', link: 'text-blue-600' },
                { bg: 'bg-[#FFFDF7]', border: 'border-amber-400/40 hover:border-amber-500', iconBg: 'bg-amber-100 text-amber-700', badge: 'text-amber-700 bg-amber-50 border-amber-200', link: 'text-amber-600' },
                { bg: 'bg-[#F8FBFF]', border: 'border-sky-400/40 hover:border-sky-500', iconBg: 'bg-sky-100 text-sky-700', badge: 'text-sky-700 bg-sky-50 border-sky-200', link: 'text-sky-600' },
                { bg: 'bg-[#F8FCFA]', border: 'border-emerald-400/40 hover:border-emerald-500', iconBg: 'bg-emerald-100 text-emerald-700', badge: 'text-emerald-700 bg-emerald-50 border-emerald-200', link: 'text-emerald-600' },
                { bg: 'bg-[#F9F8FF]', border: 'border-indigo-400/40 hover:border-indigo-500', iconBg: 'bg-indigo-100 text-indigo-600', badge: 'text-indigo-600 bg-indigo-50 border-indigo-200', link: 'text-indigo-600' },
                { bg: 'bg-[#FDF8FF]', border: 'border-purple-400/40 hover:border-purple-500', iconBg: 'bg-purple-100 text-purple-600', badge: 'text-purple-600 bg-purple-50 border-purple-200', link: 'text-purple-600' }
            ];
            const cardsHtml = list.map((c, idx) => {
                const t = cardThemes[idx % cardThemes.length];
                const rawIcon = String(c.icon || '⚡').trim();
                const iconHtml = /^<svg[\s>]/i.test(rawIcon)
                    ? rawIcon.replace(/<svg\b/i, '<svg class="w-6 h-6 shrink-0"')
                    : escapeHtmlAttr(rawIcon);
                const linkHref = (c.link || '').trim();
                const footer = linkHref
                    ? `<a href="${escapeHtmlAttr(linkHref)}" class="mt-5 pt-4 border-t border-slate-200/70 flex items-center justify-between text-xs font-bold ${t.link} hover:opacity-80 transition"><span>Explore</span><span>→</span></a>`
                    : '';
                return `<div class="w-full md:w-[calc(50%-0.75rem)] lg:w-[calc(25%-1.125rem)] holo-card card-3d ${t.bg} rounded-3xl p-7 border-2 ${t.border} shadow-sm flex flex-col justify-between hover-lift">
                    <div>
                        <div class="w-12 h-12 rounded-2xl ${t.iconBg} flex items-center justify-center text-xl font-bold mb-4 overflow-hidden">${iconHtml}</div>
                        ${c.badge ? `<span class="text-[10px] font-bold uppercase tracking-wider ${t.badge} px-2.5 py-1 rounded-full border">${escapeHtmlAttr(c.badge)}</span>` : ''}
                        <h3 class="text-lg font-bold text-slate-900 mt-3 mb-2">${escapeHtmlAttr(c.title)}</h3>
                        <p class="text-xs text-slate-600 leading-relaxed">${escapeHtmlAttr(c.description || '')}</p>
                    </div>
                    ${footer}
                </div>`;
            }).join('');
            return `<div class="flex flex-wrap justify-center gap-6">${cardsHtml}</div>`;
        };

        const renderSvcSection = (sec, id, surfaceClass) => {
            if (!sec || (!sec.heading && (!sec.cards || !sec.cards.length))) return '';
            const ctaHtml = sec.ctaText
                ? `<div class="mt-10 text-center"><a href="${escapeHtmlAttr(sec.ctaUrl || 'contact.html#proposal-form')}" class="holo-btn-primary inline-flex items-center gap-2 px-8 py-3.5 text-xs font-black uppercase tracking-wider rounded-xl">${escapeHtmlAttr(sec.ctaText)} <span>→</span></a></div>`
                : '';
            return `<section id="${escapeHtmlAttr(id)}" class="relative z-10 py-16 sm:py-24 ${surfaceClass}">
                <div class="max-w-7xl mx-auto px-4 sm:px-8 relative z-10">
                    <div class="text-center max-w-3xl mx-auto mb-12">
                        ${sec.preheading ? `<div class="site-preheading mb-2"><span class="site-preheading-dot"></span><span class="site-preheading-text">${escapeHtmlAttr(sec.preheading)}</span></div>` : ''}
                        <h2 class="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-1">${escapeHtmlAttr(sec.heading || '')}</h2>
                        ${sec.description ? `<p class="text-sm sm:text-base text-slate-500 mt-3 leading-relaxed">${escapeHtmlAttr(sec.description)}</p>` : ''}
                    </div>
                    ${renderSvcCards(sec.cards)}
                    ${ctaHtml}
                </div>
            </section>`;
        };

        if (sc.core && sc.core.heading) {
            html = html.replace(/<!-- SVC_CORE_START -->[\s\S]*?<!-- SVC_CORE_END -->/, `<!-- SVC_CORE_START -->\n${renderSvcSection(sc.core, 'core-services', 'section-framed section-surface-glass')}\n<!-- SVC_CORE_END -->`);
        }
        if (sc.email && sc.email.heading) {
            html = html.replace(/<!-- SVC_EMAIL_START -->[\s\S]*?<!-- SVC_EMAIL_END -->/, `<!-- SVC_EMAIL_START -->\n${renderSvcSection(sc.email, 'email-solutions', 'bg-transparent')}\n<!-- SVC_EMAIL_END -->`);
        }
        if (sc.web && sc.web.heading) {
            html = html.replace(/<!-- SVC_WEB_START -->[\s\S]*?<!-- SVC_WEB_END -->/, `<!-- SVC_WEB_START -->\n${renderSvcSection(sc.web, 'web-development', 'section-framed section-surface-lavender')}\n<!-- SVC_WEB_END -->`);
        }
        if (sc.php && sc.php.heading) {
            html = html.replace(/<!-- SVC_PHP_START -->[\s\S]*?<!-- SVC_PHP_END -->/, `<!-- SVC_PHP_START -->\n${renderSvcSection(sc.php, 'php-database', 'bg-transparent')}\n<!-- SVC_PHP_END -->`);
        }
        if (sc.domain && sc.domain.heading) {
            html = html.replace(/<!-- SVC_DOMAIN_START -->[\s\S]*?<!-- SVC_DOMAIN_END -->/, `<!-- SVC_DOMAIN_START -->\n${renderSvcSection(sc.domain, 'infrastructure', 'section-framed section-surface-slate-mesh')}\n<!-- SVC_DOMAIN_END -->`);
        }
        if (Array.isArray(sc.customSections) && sc.customSections.length > 0) {
            const customHtml = sc.customSections.map((cs, i) => {
                const bgClass = cs.background === 'with' ? 'section-framed section-surface-glass' : 'bg-transparent';
                return renderSvcSection(cs, `custom-service-${i + 1}`, bgClass);
            }).join('\n');
            html = html.replace(/<!-- SVC_CUSTOM_START -->[\s\S]*?<!-- SVC_CUSTOM_END -->/, `<!-- SVC_CUSTOM_START -->\n${customHtml}\n<!-- SVC_CUSTOM_END -->`);
        }
        if (sc.faq && Array.isArray(sc.faq.items) && sc.faq.items.length > 0) {
            const faqCards = sc.faq.items.map(f => `
                <div class="holo-card bg-white/95 rounded-2xl border border-slate-200/80 p-6 shadow-xs">
                    <h3 class="text-base font-bold text-slate-900 mb-2">${escapeHtmlAttr(f.q || '')}</h3>
                    <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">${escapeHtmlAttr(f.a || '')}</p>
                </div>`).join('');
            const faqHtml = `<section id="faq" class="relative z-10 py-16 sm:py-24 bg-transparent">
                <div class="max-w-4xl mx-auto px-4 sm:px-8 relative z-10">
                    <div class="text-center mb-12">
                        ${sc.faq.preheading ? `<div class="site-preheading mb-2"><span class="site-preheading-dot"></span><span class="site-preheading-text">${escapeHtmlAttr(sc.faq.preheading)}</span></div>` : ''}
                        <h2 class="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-1">${escapeHtmlAttr(sc.faq.heading || 'Frequently Asked Questions')}</h2>
                    </div>
                    <div class="space-y-4">${faqCards}</div>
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
        const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
        const host = req.get('host');
        const baseUrl = `${protocol}://${host}`;

        // Update canonical URLs to current host
        html = html.replace(/https?:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?(?=\/(?:about|services|contact|blog|$))/g, baseUrl);

        if (pageName !== 'coming-soon.html' && pageName !== 'maintenance.html') {
            html = applySiteConfigToHtml(html, pageName, config);
        }

        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('X-Robots-Tag', 'index, follow');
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

// Clean Public HTML Routes
app.get(['/', '/index.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'index.html'));
app.get(['/about', '/about.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'about.html', 'about'));
app.get(['/services', '/services.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'services.html', 'services'));
app.get(['/contact', '/contact.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'contact.html', 'contact'));
app.get(['/blog', '/blog.html'], (req, res) => {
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
                return res.status(404).send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>Article Not Found | Jyotsna Tech</title><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#F8FBFF;color:#1e293b;margin:0;"><div style="max-width:460px;background:#fff;padding:32px;border-radius:20px;border:1px solid #e2e8f0;text-align:center;"><h1 style="margin:0 0 12px;font-size:24px;">Article Not Found</h1><p style="margin:0 0 20px;color:#475569;font-size:14px;">The requested article could not be found or has not been published yet.</p><a href="/blog" style="display:inline-block;padding:10px 22px;background:#3e55b1;color:#fff;text-decoration:none;border-radius:12px;font-size:13px;font-weight:600;">Browse Insights</a></div></body></html>`);
            }

            const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
            const host = req.get('host');
            const baseUrl = `${protocol}://${host}`;
            const articleUrl = `${baseUrl}/blog/${encodeURIComponent(post.slug)}`;
            const rawImage = post.image_url ? (post.image_url.startsWith('http') ? post.image_url : `${baseUrl}${post.image_url.startsWith('/') ? '' : '/'}${post.image_url}`) : `${baseUrl}/logo-mark.png`;
            const publishedIso = post.created_at ? new Date(post.created_at.replace(' ', 'T') + 'Z').toISOString() : '';

            const articleSchema = {
                '@context': 'https://schema.org',
                '@type': 'Article',
                headline: post.title,
                description: post.excerpt || '',
                image: [rawImage],
                datePublished: publishedIso || undefined,
                author: post.author ? { '@type': 'Person', name: post.author } : { '@type': 'Organization', name: 'Jyotsna Tech Digital Ventures' },
                publisher: { '@type': 'Organization', name: 'Jyotsna Tech Digital Ventures', logo: { '@type': 'ImageObject', url: `${baseUrl}/logo-mark.png` } },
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
                .replace(/__ARTICLE_AUTHOR__/g, escapeHtmlAttr(post.author || 'Jyotsna Tech'))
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

// Sitemap.xml endpoint
app.get('/sitemap.xml', (req, res) => {
    getCachedSiteConfig((cfgErr, config) => {
        const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
        const host = req.get('host');
        const baseUrl = `${protocol}://${host}`;

        let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
        xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
        const staticPages = [''];
        if (isPageVisible(config, 'about')) staticPages.push('about');
        if (isPageVisible(config, 'services')) staticPages.push('services');
        if (isPageVisible(config, 'contact')) staticPages.push('contact');
        if (isPageVisible(config, 'blog')) staticPages.push('blog');

        staticPages.forEach(p => {
            const loc = p ? `${baseUrl}/${p}` : `${baseUrl}/`;
            xml += `  <url>\n    <loc>${loc}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>${p ? '0.8' : '1.0'}</priority>\n  </url>\n`;
        });

        if (!isPageVisible(config, 'blog')) {
            xml += `</urlset>`;
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.setHeader('X-Robots-Tag', 'index, follow');
            return res.send(xml);
        }

        db.all('SELECT slug FROM blog_posts WHERE published = 1', (err, rows) => {
            if (!err && rows) {
                rows.forEach(item => {
                    xml += `  <url>\n    <loc>${baseUrl}/blog/${item.slug}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>\n`;
                });
            }
            xml += `</urlset>`;
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.setHeader('X-Robots-Tag', 'index, follow');
            res.send(xml);
        });
    });
});

// Favicon routes
app.get(['/favicon.ico', '/favicon.png'], (req, res) => {
    const iconPath = path.join(__dirname, 'public', 'favicon.png');
    if (fs.existsSync(iconPath)) {
        return res.sendFile(iconPath);
    }
    res.sendFile(path.join(__dirname, 'favicon.png'));
});

// Admin Panel Routes
app.get('/admin', (req, res) => res.redirect('/admin/login'));
app.get(['/admin/login', '/admin/login.html'], (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin', 'login.html'));
});
app.get(['/admin/dashboard', '/admin/dashboard.html'], (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin', 'dashboard.html'));
});

// Mount API Routes
const { router: authRoutes } = require('./routes/auth');
const apiRoutes = require('./routes/api');

app.use('/api/admin', authRoutes);
app.use('/api', apiRoutes);

// Static Asset Serving from public/ (and root directory for compatibility)
const staticCacheOptions = {
    maxAge: '1h',
    etag: true,
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html') || filePath.includes('admin')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        } else if (/\.(png|jpe?g|webp|gif|svg|ico|woff2?)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        } else if (/\.(css|js)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
        }
    }
};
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
        console.log(`🚀 Jyotsna Tech Node.js Server listening on http://localhost:${PORT}`);
        console.log(`🛡️  Admin Control Panel: http://localhost:${PORT}/admin/login`);
    });
}

module.exports = app;
