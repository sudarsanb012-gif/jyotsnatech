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

// Maintenance & Coming Soon Mode Middleware with In-Memory Caching and Fast-Path
let cachedGeneralSettings = null;
let lastSettingsCacheTime = 0;

function getCachedGeneralSettings(callback) {
    const now = Date.now();
    if (cachedGeneralSettings && (now - lastSettingsCacheTime < 3000)) {
        return callback(null, cachedGeneralSettings);
    }
    db.get("SELECT value FROM settings WHERE key = 'general'", (err, row) => {
        try {
            let settings = {};
            if (row && row.value) {
                settings = JSON.parse(row.value);
            } else if (fs.existsSync(path.join(__dirname, 'settings.json'))) {
                const localSettings = JSON.parse(fs.readFileSync(path.join(__dirname, 'settings.json'), 'utf8'));
                settings = localSettings.general || {};
            }
            cachedGeneralSettings = settings;
            lastSettingsCacheTime = Date.now();
            callback(null, settings);
        } catch (e) {
            callback(e, {});
        }
    });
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

    // 2. Cached general settings evaluation for public GET requests
    getCachedGeneralSettings((err, settings) => {
        try {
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

// Helper to serve HTML with dynamic canonical tags matching current host
function sendHtmlWithDynamicCanonical(req, res, pageName) {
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

    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('X-Robots-Tag', 'index, follow');
    res.send(html);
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
app.get(['/about', '/about.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'about.html'));
app.get(['/services', '/services.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'services.html'));
app.get(['/contact', '/contact.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'contact.html'));
app.get(['/blog', '/blog.html'], (req, res) => {
    if (req.query.article) {
        return res.redirect(301, `/blog/${encodeURIComponent(req.query.article)}`);
    }
    sendHtmlWithDynamicCanonical(req, res, 'blog.html');
});

// SEO-Friendly Individual Blog Article Route (/blog/:slug) with Server-Rendered SEO, OpenGraph & Article Schema
app.get('/blog/:slug', (req, res) => {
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

        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('X-Robots-Tag', 'index, follow');
        res.send(html);
    });
});
app.get(['/coming-soon', '/coming-soon.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'coming-soon.html'));
app.get(['/maintenance', '/maintenance.html'], (req, res) => sendHtmlWithDynamicCanonical(req, res, 'maintenance.html'));

// Sitemap.xml endpoint
app.get('/sitemap.xml', (req, res) => {
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.get('host');
    const baseUrl = `${protocol}://${host}`;

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
    const staticPages = ['', 'about', 'services', 'contact', 'blog'];
    staticPages.forEach(p => {
        const loc = p ? `${baseUrl}/${p}` : `${baseUrl}/`;
        xml += `  <url>\n    <loc>${loc}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>${p ? '0.8' : '1.0'}</priority>\n  </url>\n`;
    });

    db.all('SELECT slug FROM blog_posts WHERE published = 1', (err, rows) => {
        if (!err && rows) {
            rows.forEach(item => {
                xml += `  <url>\n    <loc>${baseUrl}/blog/${item.slug}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>\n`;
            });
        }
        xml += `</urlset>`;
        res.setHeader('Content-Type', 'application/xml; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Robots-Tag', 'index, follow');
        res.send(xml);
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
