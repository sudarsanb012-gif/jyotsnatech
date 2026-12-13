const express = require('express');
const db = require('../db');
const { requireAuth, getRecentAccountActivity } = require('./auth');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const persistentStorage = require('../storage');

const router = express.Router();

// Lightweight in-memory rate limiter for public forms (anti-spam protection)
function createRateLimiter(windowMs, maxRequests) {
    const hits = new Map();
    return (req, res, next) => {
        const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
        const now = Date.now();
        const entry = hits.get(ip);
        if (!entry || now > entry.resetAt) {
            hits.set(ip, { count: 1, resetAt: now + windowMs });
            if (hits.size > 1000) {
                for (const [k, v] of hits.entries()) {
                    if (now > v.resetAt) hits.delete(k);
                }
            }
            return next();
        }
        if (entry.count >= maxRequests) {
            return res.status(429).json({ success: false, error: 'Too many submissions. Please wait a few minutes before trying again.' });
        }
        entry.count += 1;
        next();
    };
}

const formRateLimiter = createRateLimiter(10 * 60 * 1000, 15);

// Setup persistent uploads directory
const uploadsDir = persistentStorage.uploadsDir;
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer disk storage setup
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${uniqueSuffix}${ext}`);
    }
});
const upload = multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit for images and videos
    fileFilter: (req, file, cb) => {
        const allowed = /jpeg|jpg|png|webp|svg|gif|ico|mp4|webm|mov/;
        const mimeCheck = allowed.test(file.mimetype) || file.mimetype.startsWith('video/') || file.mimetype.startsWith('image/');
        const extCheck = allowed.test(path.extname(file.originalname).toLowerCase());
        if (mimeCheck && extCheck) {
            return cb(null, true);
        }
        cb(new Error('Only image (JPEG, PNG, WebP, SVG, GIF, ICO) and video (MP4, WebM, MOV) files are allowed'));
    }
});

const resumesDir = persistentStorage.resumesDir;
if (!fs.existsSync(resumesDir)) {
    fs.mkdirSync(resumesDir, { recursive: true });
}
const resumeStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, resumesDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const safeBase = path.basename(file.originalname, path.extname(file.originalname)).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
        cb(null, `${safeBase || 'resume'}-${uniqueSuffix}.pdf`);
    }
});
const uploadResume = multer({
    storage: resumeStorage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB PDF limit
    fileFilter: (req, file, cb) => {
        const isPdfExt = path.extname(file.originalname || '').toLowerCase() === '.pdf';
        const isPdfMime = file.mimetype === 'application/pdf';
        if (isPdfExt && isPdfMime) {
            return cb(null, true);
        }
        cb(new Error('Only PDF resumes (.pdf, max 5MB) are allowed'));
    }
});

// Helper for deep merging objects
function deepMerge(target, source) {
    if (!source) return target;
    const output = Object.assign({}, target);
    for (const key of Object.keys(source)) {
        if (source[key] instanceof Object && !Array.isArray(source[key])) {
            output[key] = deepMerge(target[key] || {}, source[key]);
        } else {
            output[key] = source[key];
        }
    }
    return output;
}

function readStoredFileSettings() {
    let base = {};
    if (persistentStorage.repoSettingsPath && fs.existsSync(persistentStorage.repoSettingsPath)) {
        try {
            base = JSON.parse(fs.readFileSync(persistentStorage.repoSettingsPath, 'utf8'));
        } catch (e) {
            console.error('Error reading default settings.json:', e.message);
        }
    }
    if (persistentStorage.settingsPath && persistentStorage.settingsPath !== persistentStorage.repoSettingsPath && fs.existsSync(persistentStorage.settingsPath)) {
        try {
            const persistent = JSON.parse(fs.readFileSync(persistentStorage.settingsPath, 'utf8'));
            base = deepMerge(base, persistent);
        } catch (e) {
            console.error('Error reading persistent settings.json:', e.message);
        }
    }
    return base;
}

// Settings getter (merges settings.json with settings table)
const getMergedSettings = () => {
    return new Promise((resolve) => {
        const fileSettings = readStoredFileSettings();

        db.all('SELECT key, value FROM settings', (err, rows) => {
            if (err || !rows) return resolve(fileSettings);
            const dbSettings = {};
            rows.forEach(row => {
                try {
                    dbSettings[row.key] = JSON.parse(row.value);
                } catch (e) {
                    dbSettings[row.key] = row.value;
                }
            });
            resolve(deepMerge(fileSettings, dbSettings));
        });
    });
};

// ==========================================
// PUBLIC API ENDPOINTS
// ==========================================

// GET /api/settings
router.get('/settings', async (req, res) => {
    try {
        const settings = await getMergedSettings();
        res.json({ success: true, settings });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Failed to retrieve settings' });
    }
});

// GET /api/socials
router.get('/socials', async (req, res) => {
    try {
        const settings = await getMergedSettings();
        const socials = (settings.socials || []).filter(s => s.visible !== false);
        res.json({ success: true, socials });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Failed to retrieve socials' });
    }
});

// GET /api/services
router.get('/services', (req, res) => {
    db.all('SELECT * FROM services WHERE is_active = 1 ORDER BY display_order ASC, id ASC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        const services = (rows || []).map(row => {
            try {
                row.features = JSON.parse(row.features || '[]');
            } catch (e) {
                row.features = [];
            }
            return row;
        });
        res.json({ success: true, services });
    });
});

// GET /api/team
router.get('/team', (req, res) => {
    db.all('SELECT * FROM team WHERE visible = 1 ORDER BY display_order ASC, id ASC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, team: rows || [] });
    });
});

// GET /api/testimonials
router.get('/testimonials', (req, res) => {
    db.all('SELECT * FROM testimonials WHERE published = 1 ORDER BY display_order ASC, id ASC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, testimonials: rows || [] });
    });
});

// GET /api/case-studies
router.get('/case-studies', (req, res) => {
    db.all('SELECT * FROM case_studies WHERE published = 1 ORDER BY display_order ASC, id ASC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, case_studies: rows || [] });
    });
});

// GET /api/blog
router.get('/blog', (req, res) => {
    const searchQ = (req.query.q || '').trim().toLowerCase();
    const categoryQ = (req.query.category || '').trim().toLowerCase();

    db.all(
        'SELECT id, title, slug, excerpt, content, author, tag, read_time, image_url, is_featured, show_on_home, published, created_at FROM blog_posts WHERE published = 1 ORDER BY id DESC',
        (err, rows) => {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            let posts = rows || [];
            if (categoryQ && categoryQ !== 'all' && categoryQ !== 'all articles') {
                posts = posts.filter(p => (p.tag || '').toLowerCase() === categoryQ);
            }
            if (searchQ) {
                posts = posts.filter(p =>
                    (p.title || '').toLowerCase().includes(searchQ) ||
                    (p.excerpt || '').toLowerCase().includes(searchQ) ||
                    (p.content || '').toLowerCase().includes(searchQ) ||
                    (p.tag || '').toLowerCase().includes(searchQ)
                );
            }
            res.json({ success: true, posts });
        }
    );
});

// GET /api/blog/:slug
router.get('/blog/:slug', (req, res) => {
    db.get('SELECT * FROM blog_posts WHERE slug = ? AND published = 1', [req.params.slug], (err, row) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        if (!row) return res.status(404).json({ success: false, error: 'Article not found' });
        res.json({ success: true, post: row });
    });
});

// POST /api/contact (Contact Form Submission)
router.post('/contact', formRateLimiter, (req, res) => {
    const { name, email, company, phone, service, budget, subject, message, website, loadedAt } = req.body || {};

    // Honeypot & instant-bot submission trap
    if (website && String(website).trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Unable to verify enquiry submission.' });
    }
    if (loadedAt && Number.isFinite(Number(loadedAt)) && (Date.now() - Number(loadedAt)) < 800) {
        return res.status(400).json({ success: false, error: 'Please wait a moment before submitting your enquiry.' });
    }

    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim();
    const cleanSubject = String(subject || '').trim();
    const cleanMessage = String(message || '').trim();

    if (!cleanName || !cleanEmail || !cleanSubject || !cleanMessage) {
        return res.status(400).json({ success: false, error: 'Please complete all required fields: Full Name, Business Email, Subject, and Project Details.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
        return res.status(400).json({ success: false, error: 'Please enter a valid business email address.' });
    }

    db.run(
        `INSERT INTO leads (name, email, company, phone, service, budget, subject, message, is_read) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
            cleanName,
            cleanEmail,
            String(company || '').trim(),
            String(phone || '').trim(),
            String(service || 'Other Enquiry').trim(),
            String(budget || '').trim(),
            cleanSubject,
            cleanMessage
        ],
        function (err) {
            if (err) {
                console.error('Contact form lead insert error:', err);
                return res.status(500).json({ success: false, error: 'Unable to save your enquiry right now. Please email us directly.' });
            }
            res.json({
                success: true,
                message: 'Thank you for your enquiry. Our team has received your project details and will respond to review your requirements.',
                leadId: this.lastID
            });
        }
    );
});

// POST /api/newsletter (Mailing List Subscription with Privacy Consent & Unsubscribe Token)
router.post('/newsletter', formRateLimiter, (req, res) => {
    const { email, consent, website } = req.body || {};

    if (website && String(website).trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Invalid subscription request.' });
    }
    if (!email) {
        return res.status(400).json({ success: false, error: 'Email address is required.' });
    }
    if (consent !== true && consent !== 'true' && consent !== 'on' && consent !== 1) {
        return res.status(400).json({ success: false, error: 'Please confirm your consent to receive updates before subscribing.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
        return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    const token = crypto.randomBytes(18).toString('hex');
    db.run(
        `INSERT INTO newsletter (email, status, unsubscribe_token, consent)
         VALUES (?, 'active', ?, 1)
         ON CONFLICT(email) DO UPDATE SET status = 'active', unsubscribe_token = COALESCE(newsletter.unsubscribe_token, excluded.unsubscribe_token), consent = 1`,
        [cleanEmail, token],
        function (err) {
            if (err) {
                console.error('Newsletter subscriber error:', err);
                return res.status(500).json({ success: false, error: 'Failed to register subscription. Please try again.' });
            }
            db.get('SELECT unsubscribe_token FROM newsletter WHERE email = ?', [cleanEmail], (tokErr, row) => {
                const activeToken = (row && row.unsubscribe_token) || token;
                res.json({
                    success: true,
                    message: 'Thank you for subscribing to updates from Jyotsnatech Digitalventure.',
                    unsubscribeUrl: `/api/newsletter/unsubscribe?email=${encodeURIComponent(cleanEmail)}&token=${encodeURIComponent(activeToken)}`
                });
            });
        }
    );
});

// GET /api/newsletter/unsubscribe (1-Click Unsubscribe Handler)
router.get('/newsletter/unsubscribe', (req, res) => {
    const cleanEmail = String(req.query.email || '').trim().toLowerCase();
    const token = String(req.query.token || '').trim();
    const wantsJson = req.query.format === 'json';

    if (!cleanEmail || !token) {
        return wantsJson
            ? res.status(400).json({ success: false, error: 'Missing email or token.' })
            : res.status(400).send('Invalid unsubscribe link.');
    }

    db.run(
        `UPDATE newsletter SET status = 'unsubscribed' WHERE email = ? AND unsubscribe_token = ?`,
        [cleanEmail, token],
        function (err) {
            if (err) {
                return wantsJson
                    ? res.status(500).json({ success: false, error: 'Database error' })
                    : res.status(500).send('Unable to process unsubscribe request.');
            }
            if (!this.changes) {
                return wantsJson
                    ? res.status(404).json({ success: false, error: 'Subscription record not found.' })
                    : res.status(404).send('Subscription record not found or invalid token.');
            }
            if (wantsJson) {
                return res.json({ success: true, message: 'You have been unsubscribed from Jyotsnatech mailing updates.' });
            }
            res.send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>Unsubscribed | Jyotsnatech</title><meta name="viewport" content="width=device-width,initial-scale=1"/></head><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fbff;color:#1e293b;margin:0;"><div style="max-width:460px;background:#fff;padding:32px;border-radius:16px;border:1px solid #e2e8f0;text-align:center;"><h1 style="margin:0 0 12px;font-size:22px;">Unsubscribed</h1><p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.6;"><strong>${cleanEmail.replace(/[<>&"']/g, '')}</strong> has been unsubscribed from Jyotsnatech updates.</p><a href="/blog" style="display:inline-block;padding:10px 20px;background:#3e55b1;color:#fff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:600;">Return to Blog</a></div></body></html>`);
        }
    );
});

// ==========================================
// PROTECTED ADMIN ENDPOINTS
// ==========================================

function dbGetAsync(sql, params = []) {
    return new Promise((resolve) => {
        db.get(sql, params, (err, row) => resolve(err ? null : row || null));
    });
}

function dbAllAsync(sql, params = []) {
    return new Promise((resolve) => {
        db.all(sql, params, (err, rows) => resolve(err || !Array.isArray(rows) ? [] : rows));
    });
}

// GET /api/admin/overview
router.get('/admin/overview', requireAuth, async (req, res) => {
    try {
        const [
            leadsRow,
            newsletterRow,
            servicesRow,
            blogRow,
            jobsRow,
            careerAppsRow,
            teamRow,
            recentLeads,
            recentBlogs,
            recentSubscribers,
            recentJobs,
            recentLogins,
            recentTeam
        ] = await Promise.all([
            dbGetAsync('SELECT COUNT(*) as total, SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) as unread FROM leads'),
            dbGetAsync('SELECT COUNT(*) as total FROM newsletter'),
            dbGetAsync('SELECT COUNT(*) as total FROM services'),
            dbGetAsync('SELECT COUNT(*) as total, SUM(CASE WHEN published = 1 THEN 1 ELSE 0 END) as publishedTotal FROM blog_posts'),
            dbGetAsync('SELECT COUNT(*) as total, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as activeTotal FROM job_openings'),
            dbGetAsync("SELECT COUNT(*) as total FROM career_applications WHERE status = 'new'"),
            dbGetAsync('SELECT COUNT(*) as total FROM team WHERE visible = 1'),
            dbAllAsync('SELECT id, name, email, company, service, is_read, created_at FROM leads ORDER BY id DESC LIMIT 3'),
            dbAllAsync('SELECT id, title, slug, tag, author, read_time, published, created_at FROM blog_posts ORDER BY id DESC LIMIT 3'),
            dbAllAsync('SELECT id, email, status, created_at FROM newsletter ORDER BY id DESC LIMIT 4'),
            dbAllAsync('SELECT id, title, department, employment_type, location, is_active, created_at FROM job_openings ORDER BY id DESC LIMIT 3'),
            getRecentAccountActivity(req.user.id, req.user.sessionId || null, 1).catch(() => []),
            dbAllAsync('SELECT id, name, role, company, is_founder FROM team WHERE visible = 1 ORDER BY is_founder DESC, display_order ASC, id DESC LIMIT 4')
        ]);

        res.json({
            success: true,
            stats: {
                leadsTotal: (leadsRow && leadsRow.total) || 0,
                leadsUnread: (leadsRow && leadsRow.unread) || 0,
                newsletterTotal: (newsletterRow && newsletterRow.total) || 0,
                servicesTotal: (servicesRow && servicesRow.total) || 0,
                blogTotal: (blogRow && blogRow.total) || 0,
                blogPublishedTotal: (blogRow && blogRow.publishedTotal) || 0,
                jobsTotal: (jobsRow && jobsRow.total) || 0,
                jobsActiveTotal: (jobsRow && jobsRow.activeTotal) || 0,
                careerAppsNew: (careerAppsRow && careerAppsRow.total) || 0,
                teamTotal: (teamRow && teamRow.total) || 0,
                recentLeads,
                recentBlogs,
                recentSubscribers,
                recentJobs,
                recentLogins,
                recentTeam
            }
        });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Database error' });
    }
});

// LEADS CRUD
router.get('/admin/leads', requireAuth, (req, res) => {
    db.all('SELECT * FROM leads ORDER BY id DESC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, leads: rows || [] });
    });
});

router.get('/admin/leads/export', requireAuth, (req, res) => {
    db.all(
        'SELECT id, name, email, phone, company, service, budget, subject, message, is_read, created_at FROM leads ORDER BY id DESC',
        (err, rows) => {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            const escapeCsv = (val) => {
                const str = String(val === null || val === undefined ? '' : val).replace(/\r?\n/g, ' ');
                return `"${str.replace(/"/g, '""')}"`;
            };
            const headers = ['ID', 'Status', 'Name', 'Email', 'Phone', 'Company', 'Service', 'Budget / Volume', 'Subject', 'Message', 'Date'];
            const lines = [headers.map(escapeCsv).join(',')];
            (rows || []).forEach(r => {
                lines.push([
                    r.id,
                    r.is_read ? 'Read' : 'Unread',
                    r.name,
                    r.email,
                    r.phone || '',
                    r.company || '',
                    r.service || '',
                    r.budget || '',
                    r.subject || '',
                    r.message || '',
                    r.created_at || ''
                ].map(escapeCsv).join(','));
            });
            const dateTag = new Date().toISOString().slice(0, 10);
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="jyotsnatech-leads-${dateTag}.csv"`);
            res.send('\uFEFF' + lines.join('\r\n'));
        }
    );
});

router.put('/admin/leads/:id/read', requireAuth, (req, res) => {
    const isRead = req.body.is_read !== undefined ? (req.body.is_read ? 1 : 0) : 1;
    db.run('UPDATE leads SET is_read = ? WHERE id = ?', [isRead, req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, message: 'Lead read status updated' });
    });
});

router.delete('/admin/leads/:id', requireAuth, (req, res) => {
    db.run('DELETE FROM leads WHERE id = ?', [req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, message: 'Lead deleted successfully' });
    });
});

// NEWSLETTER CRUD
router.get('/admin/newsletter', requireAuth, (req, res) => {
    db.all('SELECT * FROM newsletter ORDER BY id DESC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, subscribers: rows || [] });
    });
});

router.delete('/admin/newsletter/:id', requireAuth, (req, res) => {
    db.run('DELETE FROM newsletter WHERE id = ?', [req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, message: 'Subscriber deleted' });
    });
});

// SERVICES CRUD
router.get('/admin/services', requireAuth, (req, res) => {
    db.all('SELECT * FROM services ORDER BY display_order ASC, id ASC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        const services = (rows || []).map(r => {
            try { r.features = JSON.parse(r.features || '[]'); } catch (e) { r.features = []; }
            return r;
        });
        res.json({ success: true, services });
    });
});

router.post('/admin/services', requireAuth, (req, res) => {
    const { title, description, icon_svg, features, display_order, is_active } = req.body;
    if (!title) return res.status(400).json({ success: false, error: 'Title is required' });

    const featsJson = Array.isArray(features) ? JSON.stringify(features) : (typeof features === 'string' ? features : '[]');
    db.run(
        `INSERT INTO services (title, description, icon_svg, features, display_order, is_active) VALUES (?, ?, ?, ?, ?, ?)`,
        [title, description || '', icon_svg || '', featsJson, display_order || 0, is_active !== undefined ? (is_active ? 1 : 0) : 1],
        function (err) {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            res.json({ success: true, message: 'Service added successfully', id: this.lastID });
        }
    );
});

router.put('/admin/services/:id', requireAuth, (req, res) => {
    const { title, description, icon_svg, features, display_order, is_active } = req.body;
    const featsJson = Array.isArray(features) ? JSON.stringify(features) : (typeof features === 'string' ? features : '[]');
    db.run(
        `UPDATE services SET title = ?, description = ?, icon_svg = ?, features = ?, display_order = ?, is_active = ? WHERE id = ?`,
        [title, description, icon_svg, featsJson, display_order, is_active !== undefined ? (is_active ? 1 : 0) : 1, req.params.id],
        function (err) {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            res.json({ success: true, message: 'Service updated successfully' });
        }
    );
});

router.delete('/admin/services/:id', requireAuth, (req, res) => {
    db.run('DELETE FROM services WHERE id = ?', [req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, message: 'Service deleted' });
    });
});

// TEAM CRUD
router.get('/admin/team', requireAuth, (req, res) => {
    db.all('SELECT * FROM team ORDER BY display_order ASC, id ASC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, team: rows || [] });
    });
});

router.post('/admin/team', requireAuth, (req, res) => {
    const {
        name, role, company, phone, website, bio,
        image_url, pov_pre_heading, pov_title, pov_text,
        display_order, visible, is_founder
    } = req.body;
    if (!name) return res.status(400).json({ success: false, error: 'Name is required' });

    db.run(
        `INSERT INTO team (name, role, company, phone, website, bio, image_url, pov_pre_heading, pov_title, pov_text, display_order, visible, is_founder)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            name,
            role || '',
            company || '',
            phone || '',
            website || '',
            bio || '',
            image_url || '',
            pov_pre_heading || '',
            pov_title || '',
            pov_text || '',
            display_order || 0,
            visible ? 1 : 0,
            is_founder ? 1 : 0
        ],
        function (err) {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            res.json({ success: true, message: 'Team member added', id: this.lastID });
        }
    );
});

router.put('/admin/team/:id', requireAuth, (req, res) => {
    const {
        name, role, company, phone, website, bio,
        image_url, pov_pre_heading, pov_title, pov_text,
        display_order, visible, is_founder
    } = req.body;
    db.run(
        `UPDATE team SET name = ?, role = ?, company = ?, phone = ?, website = ?, bio = ?, image_url = ?, pov_pre_heading = ?, pov_title = ?, pov_text = ?, display_order = ?, visible = ?, is_founder = ? WHERE id = ?`,
        [
            name,
            role || '',
            company || '',
            phone || '',
            website || '',
            bio || '',
            image_url || '',
            pov_pre_heading || '',
            pov_title || '',
            pov_text || '',
            display_order || 0,
            visible ? 1 : 0,
            is_founder ? 1 : 0,
            req.params.id
        ],
        function (err) {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            res.json({ success: true, message: 'Team member updated' });
        }
    );
});

router.delete('/admin/team/:id', requireAuth, (req, res) => {
    db.run('DELETE FROM team WHERE id = ?', [req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, message: 'Team member deleted' });
    });
});

// TESTIMONIALS CRUD
router.get('/admin/testimonials', requireAuth, (req, res) => {
    db.all('SELECT * FROM testimonials ORDER BY display_order ASC, id ASC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, testimonials: rows || [] });
    });
});

router.post('/admin/testimonials', requireAuth, (req, res) => {
    const { author_name, author_role, quote, rating, author_image, published, display_order } = req.body;
    if (!author_name || !quote) return res.status(400).json({ success: false, error: 'Author name and quote are required' });

    db.run(
        `INSERT INTO testimonials (author_name, author_role, quote, rating, author_image, published, display_order) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [author_name, author_role || '', quote, rating || 5, author_image || '', published ? 1 : 0, display_order || 0],
        function (err) {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            res.json({ success: true, message: 'Testimonial added', id: this.lastID });
        }
    );
});

router.put('/admin/testimonials/:id', requireAuth, (req, res) => {
    const { author_name, author_role, quote, rating, author_image, published, display_order } = req.body;
    db.run(
        `UPDATE testimonials SET author_name = ?, author_role = ?, quote = ?, rating = ?, author_image = ?, published = ?, display_order = ? WHERE id = ?`,
        [author_name, author_role, quote, rating, author_image, published ? 1 : 0, display_order, req.params.id],
        function (err) {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            res.json({ success: true, message: 'Testimonial updated' });
        }
    );
});

router.delete('/admin/testimonials/:id', requireAuth, (req, res) => {
    db.run('DELETE FROM testimonials WHERE id = ?', [req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, message: 'Testimonial deleted' });
    });
});

// BLOG CRUD
router.get('/admin/blog', requireAuth, (req, res) => {
    db.all('SELECT * FROM blog_posts ORDER BY id DESC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, posts: rows || [] });
    });
});

router.post('/admin/blog', requireAuth, (req, res) => {
    let { title, slug, excerpt, content, author, tag, read_time, image_url, is_featured, show_on_home, published } = req.body;
    if (!title) return res.status(400).json({ success: false, error: 'Title is required' });

    if (!slug) {
        slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    }

    const featuredFlag = is_featured ? 1 : 0;
    const homeFlag = show_on_home ? 1 : 0;
    const insertPost = () => {
        db.run(
            `INSERT INTO blog_posts (title, slug, excerpt, content, author, tag, read_time, image_url, is_featured, show_on_home, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [title, slug, excerpt || '', content || '', author || 'Jyotsnatech', tag || 'Email Marketing', read_time || '5 min read', image_url || '', featuredFlag, homeFlag, published ? 1 : 0],
            function (err) {
                if (err) {
                    if (err.message && err.message.includes('UNIQUE constraint failed: blog_posts.slug')) {
                        return res.status(400).json({ success: false, error: 'A post with this slug already exists' });
                    }
                    return res.status(500).json({ success: false, error: 'Database error' });
                }
                res.json({ success: true, message: 'Article created successfully', id: this.lastID, slug });
            }
        );
    };

    if (featuredFlag) {
        db.run('UPDATE blog_posts SET is_featured = 0', insertPost);
    } else {
        insertPost();
    }
});

router.put('/admin/blog/:id', requireAuth, (req, res) => {
    const { title, slug, excerpt, content, author, tag, read_time, image_url, is_featured, show_on_home, published } = req.body;
    const featuredFlag = is_featured ? 1 : 0;
    const homeFlag = show_on_home ? 1 : 0;
    const updatePost = () => {
        db.run(
            `UPDATE blog_posts SET title = ?, slug = ?, excerpt = ?, content = ?, author = ?, tag = ?, read_time = ?, image_url = ?, is_featured = ?, show_on_home = ?, published = ? WHERE id = ?`,
            [title, slug, excerpt, content, author, tag, read_time, image_url || '', featuredFlag, homeFlag, published ? 1 : 0, req.params.id],
            function (err) {
                if (err) return res.status(500).json({ success: false, error: 'Database error' });
                res.json({ success: true, message: 'Article updated' });
            }
        );
    };

    if (featuredFlag) {
        db.run('UPDATE blog_posts SET is_featured = 0 WHERE id != ?', [req.params.id], updatePost);
    } else {
        updatePost();
    }
});

router.patch('/admin/blog/:id/home', requireAuth, (req, res) => {
    const homeFlag = req.body && req.body.show_on_home ? 1 : 0;
    db.run('UPDATE blog_posts SET show_on_home = ? WHERE id = ?', [homeFlag, req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, show_on_home: homeFlag });
    });
});

router.delete('/admin/blog/:id', requireAuth, (req, res) => {
    db.run('DELETE FROM blog_posts WHERE id = ?', [req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        res.json({ success: true, message: 'Article deleted' });
    });
});

// SETTINGS MANAGEMENT
router.get('/admin/settings', requireAuth, async (req, res) => {
    try {
        const settings = await getMergedSettings();
        res.json({ success: true, settings });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Failed to retrieve settings' });
    }
});

router.post('/admin/settings', requireAuth, async (req, res) => {
    const newSettings = req.body;
    if (!newSettings || typeof newSettings !== 'object') {
        return res.status(400).json({ success: false, error: 'Invalid settings payload' });
    }

    try {
        // Save to DB settings table
        for (const [key, value] of Object.entries(newSettings)) {
            const valStr = typeof value === 'object' ? JSON.stringify(value) : String(value);
            await new Promise((resolve, reject) => {
                db.run(
                    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
                    [key, valStr],
                    (err) => (err ? reject(err) : resolve())
                );
            });
        }

        // Also update persistent settings.json for zero-downtime resilience across deploys (ignore read-only FS errors)
        let mergedFileSettings = newSettings;
        try {
            const currentFileSettings = readStoredFileSettings();
            mergedFileSettings = deepMerge(currentFileSettings, newSettings);
            fs.writeFileSync(persistentStorage.settingsPath, JSON.stringify(mergedFileSettings, null, 2), 'utf8');
        } catch (fsErr) {
            console.warn('Could not write settings.json (non-fatal):', fsErr.message);
        }

        if (req.app && req.app.locals && typeof req.app.locals.invalidateSiteConfigCache === 'function') {
            req.app.locals.invalidateSiteConfigCache();
        }

        res.json({ success: true, message: 'Settings saved successfully', settings: mergedFileSettings });
    } catch (e) {
        console.error('Settings save error:', e);
        res.status(500).json({ success: false, error: 'Failed to save settings' });
    }
});

router.post('/admin/settings/general', requireAuth, async (req, res) => {
    const generalData = req.body;
    if (!generalData || typeof generalData !== 'object') {
        return res.status(400).json({ success: false, error: 'Invalid settings payload' });
    }
    try {
        const valStr = JSON.stringify(generalData);
        await new Promise((resolve, reject) => {
            db.run(
                `INSERT INTO settings (key, value) VALUES ('general', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
                [valStr],
                (err) => (err ? reject(err) : resolve())
            );
        });

        const currentFileSettings = readStoredFileSettings();
        currentFileSettings.general = deepMerge(currentFileSettings.general || {}, generalData);
        try {
            fs.writeFileSync(persistentStorage.settingsPath, JSON.stringify(currentFileSettings, null, 2), 'utf8');
        } catch (fsErr) {
            console.warn('Could not write general settings.json (non-fatal):', fsErr.message);
        }

        if (req.app && req.app.locals && typeof req.app.locals.invalidateSiteConfigCache === 'function') {
            req.app.locals.invalidateSiteConfigCache();
        }

        res.json({ success: true, message: 'General settings saved successfully', settings: currentFileSettings });
    } catch (e) {
        console.error('Settings save error:', e);
        res.status(500).json({ success: false, error: 'Failed to save settings' });
    }
});

// MULTER FILE UPLOAD & LOCAL MEDIA LIBRARY (Hostinger-ready, stored in public/uploads)
router.post('/upload', requireAuth, upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, error: 'No file uploaded' });
    }
    const publicUrl = `/uploads/${req.file.filename}`;
    res.json({
        success: true,
        url: publicUrl,
        filename: req.file.filename,
        mimetype: req.file.mimetype,
        size: req.file.size
    });
});

router.get('/admin/media', requireAuth, async (req, res) => {
    try {
        const settings = await getMergedSettings();
        const promo = settings.promo || {};
        const popup = promo.popup || {};
        const hc = settings.homeContent || {};

        const dbRefs = await new Promise((resolve) => {
            const refs = { blog: [], team: [], testimonials: [] };
            db.all('SELECT title, image_url, content FROM blog_posts', (e1, blogs) => {
                if (!e1 && Array.isArray(blogs)) refs.blog = blogs;
                db.all('SELECT name, image_url FROM team', (e2, teamRows) => {
                    if (!e2 && Array.isArray(teamRows)) refs.team = teamRows;
                    db.all('SELECT author_name, author_image FROM testimonials', (e3, testRows) => {
                        if (!e3 && Array.isArray(testRows)) refs.testimonials = testRows;
                        resolve(refs);
                    });
                });
            });
        });

        fs.readdir(uploadsDir, (err, files) => {
            if (err) return res.status(500).json({ success: false, error: 'Unable to read uploads directory' });
            const allowedExt = /\.(jpe?g|png|webp|svg|gif|ico|mp4|webm|mov)$/i;
            const items = (files || [])
                .filter(f => allowedExt.test(f))
                .map(f => {
                    const fullPath = path.join(uploadsDir, f);
                    const stat = fs.statSync(fullPath);
                    const needle1 = `/uploads/${f}`;
                    const needle2 = `uploads/${f}`;
                    const matches = (val) => typeof val === 'string' && (val.includes(needle1) || val.includes(needle2));

                    const usedIn = [];
                    if (matches(popup.desktop_image)) usedIn.push('Popup (Desktop)');
                    if (matches(popup.mobile_image)) usedIn.push('Popup (Mobile)');
                    if (matches(hc.videoUrl)) usedIn.push('Home Video');
                    if (dbRefs.blog.some(b => matches(b.image_url) || matches(b.content))) usedIn.push('Blog');
                    if (dbRefs.team.some(t => matches(t.image_url))) usedIn.push('Team');
                    if (dbRefs.testimonials.some(t => matches(t.author_image))) usedIn.push('Reviews');

                    return {
                        filename: f,
                        url: `/uploads/${f}`,
                        size: stat.size,
                        createdAt: stat.mtimeMs,
                        used: usedIn.length > 0,
                        usedIn
                    };
                })
                .sort((a, b) => b.createdAt - a.createdAt);
            res.json({ success: true, media: items });
        });
    } catch (e) {
        res.status(500).json({ success: false, error: 'Unable to load media library' });
    }
});

router.delete('/admin/media/:filename', requireAuth, (req, res) => {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!safeName || safeName === '.' || safeName === '..') {
        return res.status(400).json({ success: false, error: 'Invalid filename' });
    }
    const targetPath = path.join(uploadsDir, safeName);
    if (!fs.existsSync(targetPath)) {
        return res.status(404).json({ success: false, error: 'File not found' });
    }
    fs.unlink(targetPath, (err) => {
        if (err) return res.status(500).json({ success: false, error: 'Failed to delete file' });
        res.json({ success: true, message: 'Media file deleted' });
    });
});

// ==========================================
// CAREERS: PUBLIC & ADMIN ENDPOINTS
// ==========================================

function sanitizeCareerRichHtml(raw) {
    let html = String(raw || '').trim();
    if (!html) return '';
    // Strip executable or dangerous tags and event/javascript handlers
    html = html.replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '');
    html = html.replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*\/?>/gi, '');
    html = html.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    html = html.replace(/href\s*=\s*(["'])\s*javascript:[^"']*\1/gi, 'href="#"');
    return html;
}

// GET /api/careers/jobs (Public: returns only company-confirmed active roles)
router.get('/careers/jobs', async (req, res) => {
    try {
        const settings = await getMergedSettings();
        if (settings && settings.pageVisibility && settings.pageVisibility.careers === false) {
            return res.status(404).json({ success: false, error: 'Careers page is currently unavailable' });
        }
    } catch (_) {}

    db.all(
        'SELECT id, title, department, employment_type, location, description, requirements, created_at FROM job_openings WHERE is_active = 1 ORDER BY id DESC',
        (err, rows) => {
            if (err) return res.status(500).json({ success: false, error: 'Failed to load job openings' });
            res.json({ success: true, jobs: rows || [] });
        }
    );
});

// POST /api/careers/apply (Public: submits application with PDF resume)
router.post('/careers/apply', async (req, res) => {
    try {
        const settings = await getMergedSettings();
        if (settings && settings.pageVisibility && settings.pageVisibility.careers === false) {
            return res.status(404).json({ success: false, error: 'Careers page is currently unavailable' });
        }
    } catch (_) {}

    uploadResume.single('resume')(req, res, (uploadErr) => {
        if (uploadErr) {
            return res.status(400).json({ success: false, error: uploadErr.message || 'Invalid resume file' });
        }

        const { fullName, email, phone, position, experienceLevel, portfolioUrl, coverMessage } = req.body || {};
        const cleanName = String(fullName || '').trim();
        const cleanEmail = String(email || '').trim();
        const cleanPhone = String(phone || '').trim();
        const cleanPosition = String(position || '').trim();
        const cleanExp = String(experienceLevel || '').trim();
        const cleanPortfolio = String(portfolioUrl || '').trim();
        const cleanCover = String(coverMessage || '').trim();

        const removeUploaded = () => {
            if (req.file && req.file.path && fs.existsSync(req.file.path)) {
                try { fs.unlinkSync(req.file.path); } catch (_) {}
            }
        };

        if (cleanName.length < 2) {
            removeUploaded();
            return res.status(400).json({ success: false, error: 'Please enter your full name.' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            removeUploaded();
            return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
        }
        if (cleanPhone.replace(/\D/g, '').length < 7) {
            removeUploaded();
            return res.status(400).json({ success: false, error: 'Please enter a valid phone number.' });
        }
        if (!cleanPosition) {
            removeUploaded();
            return res.status(400).json({ success: false, error: 'Please select or enter the position you are applying for.' });
        }
        if (!cleanExp) {
            removeUploaded();
            return res.status(400).json({ success: false, error: 'Please select your experience level.' });
        }
        if (cleanPortfolio && !/^https?:\/\/.+/i.test(cleanPortfolio)) {
            removeUploaded();
            return res.status(400).json({ success: false, error: 'LinkedIn / Portfolio URL must start with http:// or https://' });
        }
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'Please upload your resume in PDF format (max 5MB).' });
        }
        if (cleanCover.length < 10) {
            removeUploaded();
            return res.status(400).json({ success: false, error: 'Please write a short cover message (at least 10 characters).' });
        }

        const resumeUrl = `/uploads/resumes/${req.file.filename}`;
        const resumeFilename = req.file.originalname || req.file.filename;

        db.run(
            `INSERT INTO career_applications (full_name, email, phone, position, experience_level, portfolio_url, resume_url, resume_filename, cover_message)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [cleanName, cleanEmail, cleanPhone, cleanPosition, cleanExp, cleanPortfolio, resumeUrl, resumeFilename, cleanCover],
            function (err) {
                if (err) {
                    removeUploaded();
                    return res.status(500).json({ success: false, error: 'Failed to submit application. Please try again.' });
                }
                res.json({
                    success: true,
                    id: this.lastID,
                    message: 'Thank you! Your application has been received by our hiring team.'
                });
            }
        );
    });
});

// ADMIN CAREERS ENDPOINTS
router.get('/admin/careers/jobs', requireAuth, (req, res) => {
    db.all('SELECT * FROM job_openings ORDER BY id DESC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Failed to load job openings' });
        res.json({ success: true, jobs: rows || [] });
    });
});

router.post('/admin/careers/jobs', requireAuth, (req, res) => {
    const { title, department, employment_type, location, description, requirements, is_active } = req.body || {};
    if (!title || !String(title).trim() || !department || !String(department).trim()) {
        return res.status(400).json({ success: false, error: 'Role title and department are required' });
    }
    db.run(
        `INSERT INTO job_openings (title, department, employment_type, location, description, requirements, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
            String(title).trim(),
            String(department).trim(),
            String(employment_type || 'Full-Time').trim(),
            String(location || 'Bhubaneswar / Remote').trim(),
            sanitizeCareerRichHtml(description || ''),
            sanitizeCareerRichHtml(requirements || ''),
            is_active === false || is_active === 0 ? 0 : 1
        ],
        function (err) {
            if (err) return res.status(500).json({ success: false, error: 'Failed to create job opening' });
            res.json({ success: true, id: this.lastID });
        }
    );
});

router.put('/admin/careers/jobs/:id', requireAuth, (req, res) => {
    const { title, department, employment_type, location, description, requirements, is_active } = req.body || {};
    db.run(
        `UPDATE job_openings SET title = COALESCE(?, title), department = COALESCE(?, department), employment_type = COALESCE(?, employment_type), location = COALESCE(?, location), description = COALESCE(?, description), requirements = COALESCE(?, requirements), is_active = COALESCE(?, is_active) WHERE id = ?`,
        [
            title !== undefined ? String(title).trim() : null,
            department !== undefined ? String(department).trim() : null,
            employment_type !== undefined ? String(employment_type).trim() : null,
            location !== undefined ? String(location).trim() : null,
            description !== undefined ? sanitizeCareerRichHtml(description) : null,
            requirements !== undefined ? sanitizeCareerRichHtml(requirements) : null,
            is_active !== undefined ? (is_active ? 1 : 0) : null,
            req.params.id
        ],
        function (err) {
            if (err) return res.status(500).json({ success: false, error: 'Failed to update job opening' });
            res.json({ success: true });
        }
    );
});

router.delete('/admin/careers/jobs/:id', requireAuth, (req, res) => {
    db.run('DELETE FROM job_openings WHERE id = ?', [req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Failed to delete job opening' });
        res.json({ success: true });
    });
});

router.get('/admin/careers/applications', requireAuth, (req, res) => {
    db.all('SELECT * FROM career_applications ORDER BY created_at DESC, id DESC', (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: 'Failed to load applications' });
        res.json({ success: true, applications: rows || [] });
    });
});

router.put('/admin/careers/applications/:id', requireAuth, (req, res) => {
    const status = String((req.body && req.body.status) || 'reviewed').trim();
    db.run('UPDATE career_applications SET status = ? WHERE id = ?', [status, req.params.id], function (err) {
        if (err) return res.status(500).json({ success: false, error: 'Failed to update status' });
        res.json({ success: true });
    });
});

router.delete('/admin/careers/applications/:id', requireAuth, (req, res) => {
    db.get('SELECT resume_url FROM career_applications WHERE id = ?', [req.params.id], (err, row) => {
        db.run('DELETE FROM career_applications WHERE id = ?', [req.params.id], function (delErr) {
            if (delErr) return res.status(500).json({ success: false, error: 'Failed to delete application' });
            if (row && row.resume_url && row.resume_url.startsWith('/uploads/resumes/')) {
                const filePath = path.join(resumesDir, path.basename(row.resume_url));
                if (fs.existsSync(filePath)) {
                    try { fs.unlinkSync(filePath); } catch (_) {}
                }
            }
            res.json({ success: true });
        });
    });
});

module.exports = router;
