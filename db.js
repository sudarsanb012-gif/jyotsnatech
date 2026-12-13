const path = require('path');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const storage = require('./storage');

let db;

if (process.env.TURSO_DATABASE_URL) {
    const { createClient } = require('@libsql/client');
    const client = createClient({
        url: process.env.TURSO_DATABASE_URL,
        authToken: process.env.TURSO_AUTH_TOKEN
    });

    db = {
        get(sql, params, callback) {
            if (typeof params === 'function') {
                callback = params;
                params = [];
            }
            params = Array.isArray(params) ? params : (params !== undefined ? [params] : []);
            client.execute({ sql, args: params })
                .then(res => {
                    const row = res.rows && res.rows.length > 0 ? res.rows[0] : undefined;
                    if (callback) callback(null, row);
                })
                .catch(err => {
                    console.error('Turso DB Error:', err);
                    if (callback) callback(err);
                });
        },
        all(sql, params, callback) {
            if (typeof params === 'function') {
                callback = params;
                params = [];
            }
            params = Array.isArray(params) ? params : (params !== undefined ? [params] : []);
            client.execute({ sql, args: params })
                .then(res => {
                    if (callback) callback(null, res.rows || []);
                })
                .catch(err => {
                    console.error('Turso DB Error:', err);
                    if (callback) callback(err, []);
                });
        },
        run(sql, params, callback) {
            if (typeof params === 'function') {
                callback = params;
                params = [];
            }
            params = Array.isArray(params) ? params : (params !== undefined ? [params] : []);
            client.execute({ sql, args: params })
                .then(res => {
                    if (callback) callback.call({ lastID: Number(res.lastInsertRowid || 0), changes: res.rowsAffected || 0 }, null);
                })
                .catch(err => {
                    if (!err.message || !err.message.includes('duplicate column name')) {
                        console.error('Turso DB Error:', err.message || err);
                    }
                    if (callback) callback.call({ lastID: 0, changes: 0 }, err);
                });
        },
        prepare(sql) {
            return {
                run(params, callback) {
                    params = Array.isArray(params) ? params : (params !== undefined ? [params] : []);
                    client.execute({ sql, args: params })
                        .then(res => { if (callback) callback(null); })
                        .catch(err => { if (callback) callback(err); });
                },
                finalize(callback) {
                    if (callback) callback(null);
                }
            };
        },
        serialize(fn) {
            if (fn) fn();
        },
        on(event, fn) {}
    };
} else {
    const dbPath = storage.dbPath;
    let nativeSqlite = null;
    try {
        const origEmitWarning = process.emitWarning;
        process.emitWarning = function (warning, ...args) {
            const msg = typeof warning === 'string' ? warning : (warning && warning.message) || '';
            if (msg.includes('SQLite is an experimental feature')) return;
            return origEmitWarning.call(this, warning, ...args);
        };
        nativeSqlite = require('node:sqlite');
    } catch (_) {
        nativeSqlite = null;
    }

    if (nativeSqlite && typeof nativeSqlite.DatabaseSync === 'function') {
        const nativeDb = new nativeSqlite.DatabaseSync(dbPath);

        const normalizeParams = (params) => {
            if (params === undefined || params === null) return [];
            const arr = Array.isArray(params) ? params : [params];
            return arr.map((val) => {
                if (val === undefined || val === null) return null;
                if (typeof val === 'boolean') return val ? 1 : 0;
                return val;
            });
        };

        const toPlainRow = (row) => (row && typeof row === 'object' ? { ...row } : row);

        db = {
            get(sql, params, callback) {
                if (typeof params === 'function') {
                    callback = params;
                    params = [];
                }
                const args = normalizeParams(params);
                try {
                    const row = nativeDb.prepare(sql).get(...args);
                    if (callback) callback(null, row ? toPlainRow(row) : undefined);
                } catch (err) {
                    if (callback) callback(err);
                    else console.error('SQLite get error:', err.message || err);
                }
            },
            all(sql, params, callback) {
                if (typeof params === 'function') {
                    callback = params;
                    params = [];
                }
                const args = normalizeParams(params);
                try {
                    const rows = nativeDb.prepare(sql).all(...args);
                    const plainRows = Array.isArray(rows) ? rows.map(toPlainRow) : [];
                    if (callback) callback(null, plainRows);
                } catch (err) {
                    if (callback) callback(err, []);
                    else console.error('SQLite all error:', err.message || err);
                }
            },
            run(sql, params, callback) {
                if (typeof params === 'function') {
                    callback = params;
                    params = [];
                }
                const args = normalizeParams(params);
                try {
                    const info = nativeDb.prepare(sql).run(...args);
                    const ctx = {
                        lastID: Number((info && info.lastInsertRowid) || 0),
                        changes: Number((info && info.changes) || 0)
                    };
                    if (callback) callback.call(ctx, null);
                } catch (err) {
                    if (callback) callback.call({ lastID: 0, changes: 0 }, err);
                    else if (!err.message || !err.message.includes('duplicate column name')) {
                        console.error('SQLite run error:', err.message || err);
                    }
                }
            },
            prepare(sql) {
                const stmt = nativeDb.prepare(sql);
                return {
                    run(params, callback) {
                        if (typeof params === 'function') {
                            callback = params;
                            params = [];
                        }
                        const args = normalizeParams(params);
                        try {
                            const info = stmt.run(...args);
                            const ctx = {
                                lastID: Number((info && info.lastInsertRowid) || 0),
                                changes: Number((info && info.changes) || 0)
                            };
                            if (callback) callback.call(ctx, null);
                        } catch (err) {
                            if (callback) callback.call({ lastID: 0, changes: 0 }, err);
                            else console.error('SQLite prepare.run error:', err.message || err);
                        }
                    },
                    finalize(callback) {
                        if (callback) callback(null);
                    }
                };
            },
            serialize(fn) {
                if (fn) fn();
            },
            on(event, fn) {}
        };
    } else {
        const sqlite3 = require('sqlite3').verbose();
        db = new sqlite3.Database(dbPath);
        db.on('error', (err) => {
            console.error('Database error:', err.message || err);
        });
    }
}

// Initialize schema & performance pragmas
db.serialize(() => {
    // Fast Pragmas for local SQLite
    if (!process.env.TURSO_DATABASE_URL) {
        db.run("PRAGMA busy_timeout = 5000;");
        db.run("PRAGMA journal_mode = WAL;");
        db.run("PRAGMA synchronous = NORMAL;");
        db.run("PRAGMA temp_store = MEMORY;");
        db.run("PRAGMA cache_size = -64000;");
    }

    // 1. Settings table
    db.run(`CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT UNIQUE NOT NULL,
        value TEXT NOT NULL
    )`);

    // 2. Users table (Admin auth)
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE,
        password TEXT,
        name TEXT
    )`);

    // 2b. Account Activity table (Login sessions & device history)
    db.run(`CREATE TABLE IF NOT EXISTS account_activity (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        email TEXT,
        session_id TEXT,
        device_name TEXT,
        browser TEXT,
        os TEXT,
        device_type TEXT,
        ip_address TEXT,
        user_agent TEXT,
        status TEXT DEFAULT 'active',
        logged_in_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        logged_out_at DATETIME
    )`);

    // 2c. Confirmed Job Openings table (Careers)
    db.run(`CREATE TABLE IF NOT EXISTS job_openings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        department TEXT NOT NULL,
        employment_type TEXT DEFAULT 'Full-Time',
        location TEXT DEFAULT 'Bhubaneswar / Remote',
        description TEXT,
        requirements TEXT DEFAULT '',
        is_active INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 2d. Career Applications table
    db.run(`CREATE TABLE IF NOT EXISTS career_applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        position TEXT NOT NULL,
        experience_level TEXT NOT NULL,
        portfolio_url TEXT,
        resume_url TEXT,
        resume_filename TEXT,
        cover_message TEXT NOT NULL,
        status TEXT DEFAULT 'new',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 3. Leads table (Contact Form)
    db.run(`CREATE TABLE IF NOT EXISTS leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT,
        company TEXT,
        service TEXT,
        budget TEXT,
        message TEXT,
        is_read INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Drop legacy audit_requests table (consolidated into unified Contact / Leads)
    db.run(`DROP TABLE IF EXISTS audit_requests`);

    // 5. Newsletter Subscribers table
    db.run(`CREATE TABLE IF NOT EXISTS newsletter (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        status TEXT DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 6. Services table
    db.run(`CREATE TABLE IF NOT EXISTS services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        icon_svg TEXT,
        features TEXT DEFAULT '[]',
        display_order INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 7. Team table
    db.run(`CREATE TABLE IF NOT EXISTS team (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        role TEXT,
        company TEXT,
        phone TEXT,
        website TEXT,
        bio TEXT,
        image_url TEXT,
        pov_pre_heading TEXT,
        pov_title TEXT,
        pov_text TEXT,
        display_order INTEGER DEFAULT 0,
        visible INTEGER DEFAULT 1,
        is_founder INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    db.run(`ALTER TABLE team ADD COLUMN company TEXT`, () => {});
    db.run(`ALTER TABLE team ADD COLUMN phone TEXT`, () => {});
    db.run(`ALTER TABLE team ADD COLUMN website TEXT`, () => {});
    db.run(`ALTER TABLE team ADD COLUMN pov_pre_heading TEXT`, () => {});
    db.run(`ALTER TABLE team ADD COLUMN pov_title TEXT`, () => {});
    db.run(`ALTER TABLE team ADD COLUMN pov_text TEXT`, () => {});

    // 8. Testimonials table
    db.run(`CREATE TABLE IF NOT EXISTS testimonials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        author_name TEXT NOT NULL,
        author_role TEXT,
        quote TEXT,
        rating INTEGER DEFAULT 5,
        author_image TEXT,
        published INTEGER DEFAULT 1,
        display_order INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 9. Case Studies table
    db.run(`CREATE TABLE IF NOT EXISTS case_studies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        client TEXT,
        metric TEXT,
        excerpt TEXT,
        content TEXT,
        published INTEGER DEFAULT 1,
        display_order INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 10. Blog Posts table
    db.run(`CREATE TABLE IF NOT EXISTS blog_posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        excerpt TEXT,
        content TEXT,
        author TEXT,
        tag TEXT,
        read_time TEXT,
        published INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Safe Idempotent Column Migrations
    const safeAlter = (sql) => {
        db.run(sql, (err) => {
            if (err && !String(err.message || err).includes('duplicate column name')) {
                console.error('Migration notice:', err.message || err);
            }
        });
    };
    safeAlter('ALTER TABLE leads ADD COLUMN phone TEXT');
    safeAlter('ALTER TABLE leads ADD COLUMN subject TEXT');
    safeAlter('ALTER TABLE newsletter ADD COLUMN unsubscribe_token TEXT');
    safeAlter('ALTER TABLE newsletter ADD COLUMN consent INTEGER DEFAULT 1');
    safeAlter('ALTER TABLE blog_posts ADD COLUMN image_url TEXT');
    safeAlter('ALTER TABLE blog_posts ADD COLUMN is_featured INTEGER DEFAULT 0');
    safeAlter('ALTER TABLE blog_posts ADD COLUMN show_on_home INTEGER DEFAULT 0');
    safeAlter("ALTER TABLE job_openings ADD COLUMN requirements TEXT DEFAULT ''");

    // Indexes
    db.run(`CREATE INDEX IF NOT EXISTS idx_leads_is_read ON leads(is_read)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(id DESC)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_services_active ON services(is_active)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_blog_slug ON blog_posts(slug)`);

    // Seed default admin
    db.get('SELECT COUNT(*) as count FROM users', (err, row) => {
        if (!err && row && row.count === 0) {
            const defaultEmail = 'admin@jyotsnatech.com';
            const defaultPassword = 'admin123';
            const salt = bcrypt.genSaltSync(10);
            const hash = bcrypt.hashSync(defaultPassword, salt);
            db.run('INSERT INTO users (email, password, name) VALUES (?, ?, ?)', [defaultEmail, hash, 'Jyotsnatech SRE Admin']);
            console.log('Seeded default admin user: admin@jyotsnatech.com / admin123');
        }
    });

    // Seed default services
    db.get('SELECT COUNT(*) as count FROM services', (err, row) => {
        if (!err && row && row.count === 0) {
            const services = [
                {
                    title: 'Dedicated MTA Cloud Infrastructure',
                    description: 'Custom-tuned Postfix and KumoMTA clusters deployed on isolated bare-metal cloud nodes with dedicated IPv4 ranges and custom rDNS.',
                    icon_svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>`,
                    features: JSON.stringify(['Bare-Metal Compute Isolation', 'Custom FCrDNS & IPv4/IPv6 Pools', 'Sub-15ms Local ISP Dispatch']),
                    display_order: 1
                },
                {
                    title: 'Inbox Deliverability & Spam Score Audit',
                    description: 'Deep-packet seedlist testing across Gmail, Yahoo, Microsoft 365, and Apple Mail to identify and cure inbox placement bottlenecks.',
                    icon_svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>`,
                    features: JSON.stringify(['Seedlist ISP Inboxing Analysis', 'SpamAssassin & Barracuda Simulation', 'Header & DKIM Signature Debugging']),
                    display_order: 2
                },
                {
                    title: 'Automated IP Warming & Reputation Recovery',
                    description: 'Algorithmic volume ramp schedules with adaptive pacing, real-time bounce classification, and automated feedback loop parsing.',
                    icon_svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>`,
                    features: JSON.stringify(['Adaptive Volume Ramp Schedules', 'Automated Postmaster Reputation Monitoring', 'ISP De-listing & Remediation']),
                    display_order: 3
                },
                {
                    title: 'DMARC Enforce & BIMI Certification',
                    description: 'Full migration to p=reject policy without packet drops, combined with Verified Mark Certificate (VMC) deployment for verified inbox avatars.',
                    icon_svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
                    features: JSON.stringify(['DMARC Alignment (SPF + DKIM)', 'Aggregate XML RUA/RUF Telemetry', 'BIMI SVG & VMC Deployment']),
                    display_order: 4
                },
                {
                    title: 'List Hygiene & Syntax Sanitation',
                    description: 'Multi-layer SMTP handshake verification, disposable domain scrubbing, and honeypot avoidance engine before messages reach the queue.',
                    icon_svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>`,
                    features: JSON.stringify(['Real-Time MX Handshake Testing', 'Spam Trap & Honeypot Detection', 'Catch-All Risk Classification']),
                    display_order: 5
                },
                {
                    title: 'High-Volume Relay & Microservice API',
                    description: 'Ultra-low-latency SMTP relay endpoints and RESTful batch dispatch APIs capable of sustained 100,000+ messages per minute.',
                    icon_svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8l4 4-4 4"/></svg>`,
                    features: JSON.stringify(['RESTful Batch Endpoints', 'Sub-second Webhook Callbacks', 'TLS 1.3 & DANE Cipher Suites']),
                    display_order: 6
                }
            ];

            const stmt = db.prepare(`INSERT INTO services (title, description, icon_svg, features, display_order, is_active) VALUES (?, ?, ?, ?, ?, 1)`);
            services.forEach(s => {
                stmt.run([s.title, s.description, s.icon_svg, s.features, s.display_order]);
            });
            stmt.finalize();
            console.log('Seeded default services for Jyotsnatech');
        }
    });

    // Clear legacy external team portrait photos cleanly
    db.run(`UPDATE team SET image_url = '' WHERE image_url LIKE '%unsplash%'`);

    // Migrate blog author away from removed placeholder
    db.run(`UPDATE blog_posts SET author = 'Jyotsnatech Editorial' WHERE author = 'Rajeshwar Sharma'`);

    // Replace earlier dummy seed with verified Jyotsnatech founders only
    db.run(`DELETE FROM team WHERE name IN ('Rajeshwar Sharma', 'Priya Mukherjee', 'Vikramaditya Sengupta', 'Ananya Deshmukh')`, () => {
        db.get('SELECT COUNT(*) as count FROM team', (err, row) => {
            if (!err && row && row.count === 0) {
                const founders = [
                    {
                        name: 'Sudarsan Behera',
                        role: 'Founder & CEO',
                        company: 'Jyotsnatech',
                        phone: '+91 7008054220',
                        website: 'https://jyotsnatechdigitalventures.com/',
                        bio: 'Driving business vision, digital communications architecture, and client growth across email marketing and web platforms.',
                        image_url: '',
                        pov_pre_heading: "Founder's POV",
                        pov_title: 'Dependable Digital Growth',
                        pov_text: 'At Jyotsnatech, our focus is simple: deliver dependable email communication, resilient web systems, and measurable digital growth that businesses can count on every day.',
                        display_order: 1,
                        is_founder: 1
                    },
                    {
                        name: 'Samir Kumar Behera',
                        role: 'Co-Founder & CFO',
                        company: 'Jyotsnatech',
                        phone: '+91 9040903066',
                        website: 'https://jyotsnatechdigitalventures.com/',
                        bio: 'Leading financial strategy, client partnerships, and sustainable digital infrastructure scale.',
                        image_url: '',
                        pov_pre_heading: "Co-Founder's POV",
                        pov_title: 'Value & Long-Term Trust',
                        pov_text: 'Strong technology must translate into clear business outcomes. We combine operational discipline, transparent execution, and long-term partnership so every engagement creates lasting value.',
                        display_order: 2,
                        is_founder: 1
                    }
                ];

                const stmt = db.prepare(`INSERT INTO team (name, role, company, phone, website, bio, image_url, pov_pre_heading, pov_title, pov_text, display_order, visible, is_founder) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`);
                founders.forEach(t => {
                    stmt.run([t.name, t.role, t.company, t.phone, t.website, t.bio, t.image_url, t.pov_pre_heading, t.pov_title, t.pov_text, t.display_order, t.is_founder]);
                });
                stmt.finalize();
                console.log('Seeded Jyotsnatech founders in team table');
            }
        });
    });

    // Seed default testimonials
    db.get('SELECT COUNT(*) as count FROM testimonials', (err, row) => {
        if (!err && row && row.count === 0) {
            const testimonials = [
                {
                    author_name: 'Devendra Kothari',
                    author_role: 'Chief Technology Officer, FinScale Global',
                    quote: 'Jyotsnatech transformed our mission-critical transactional email delivery. Migrating 35 million OTPs and statements per month to their private MTA lowered our spam rates to virtually zero.',
                    rating: 5,
                    author_image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
                    published: 1,
                    display_order: 1
                },
                {
                    author_name: 'Sarah Lindqvist',
                    author_role: 'Head of Growth Engineering, OmniRetail SaaS',
                    quote: 'After Google & Yahoo enforced DMARC in 2024, our primary domain lost 30% inbox placement overnight. Jyotsnatech fixed our alignment, warmed 12 dedicated IPs, and restored 99.8% inbox rates within 14 days.',
                    rating: 5,
                    author_image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
                    published: 1,
                    display_order: 2
                },
                {
                    author_name: 'Arjun Nambiar',
                    author_role: 'VP Infrastructure, QuickLogistics India',
                    quote: 'Their 24/7 SRE NOC is real. Whenever an ISP algorithm shifts, their automated feedback loop parsers isolate the problem before our delivery queues are impacted. Outstanding technical partner.',
                    rating: 5,
                    author_image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
                    published: 1,
                    display_order: 3
                }
            ];

            const stmt = db.prepare(`INSERT INTO testimonials (author_name, author_role, quote, rating, author_image, published, display_order) VALUES (?, ?, ?, ?, ?, ?, ?)`);
            testimonials.forEach(item => {
                stmt.run([item.author_name, item.author_role, item.quote, item.rating, item.author_image, item.published, item.display_order]);
            });
            stmt.finalize();
            console.log('Seeded default testimonials');
        }
    });

    // Seed default blog article
    db.get('SELECT COUNT(*) as count FROM blog_posts', (err, row) => {
        if (!err && row && row.count === 0) {
            const article = {
                title: "The Complete Engineering Guide to Surviving Google & Yahoo's 2025 DMARC Mandates",
                slug: "complete-engineering-guide-dmarc-mandates-2025",
                excerpt: "A deep technical teardown of alignment requirements, SPF 10-lookup limits, DKIM 2048-bit rotation, and RFC 7960 multi-hop message authentication for enterprise senders.",
                content: `<p>In early 2024, Google and Yahoo enacted unprecedented mandatory sender requirements that permanently altered the global email deliverability ecosystem. Senders generating more than 5,000 messages per day were suddenly required to implement strict SPF and DKIM alignment, maintain a Google Postmaster spam rate strictly below 0.3%, and deploy DMARC records.</p><h3>The SPF 10-DNS Lookup Trap</h3><p>RFC 7208 mandates that an SPF evaluation must not exceed 10 DNS lookups. Most growing SaaS platforms inadvertently violate this limit when chaining third-party tools (Zendesk, Salesforce, HubSpot, Stripe) into their root SPF record. Once the 10-lookup boundary is crossed, receiving MTAs return a PermError, voiding authentication and triggering automatic spam routing.</p><h3>Why DMARC Alignment Trumps Raw Authentication</h3><p>Many engineering teams falsely assume that passing SPF and DKIM is sufficient. Under modern anti-phishing algorithms, receiver MTAs test for identifier alignment between the visible RFC 5322 From header and the authenticated domain in the RFC 5321 Return-Path or DKIM d= tag.</p>`,
                author: "Rajeshwar Sharma",
                tag: "MTA Protocols",
                read_time: "12 min read",
                published: 1
            };

            db.run(`INSERT INTO blog_posts (title, slug, excerpt, content, author, tag, read_time, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [article.title, article.slug, article.excerpt, article.content, article.author, article.tag, article.read_time, article.published]);
            console.log('Seeded default blog article');
        }
    });

    // Ensure existing SQLite / Turso brand naming and service links stay synchronized
    const normalizeBrandString = (val) => {
        if (typeof val !== 'string' || !val) return val;
        const masks = [];
        const mask = (s) => { masks.push(s); return `__BMASK_${masks.length - 1}__`; };
        let out = val
            .replace(/https?:\/\/[^\s"'<>)]+/gi, mask)
            .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, mask)
            .replace(/@jyotsnatech\b/gi, mask)
            .replace(/JYOTSNATECH\+DIGITALVENTURES\+PRIVATE\+LIMITED/g, mask);
        out = out
            .replace(/JYOTSNA\s+TECH/g, 'JYOTSNATECH')
            .replace(/Jyotsna\s+Tech/g, 'Jyotsnatech')
            .replace(/JyotsnaTech/g, 'Jyotsnatech')
            .replace(/DIGITAL\s+VENTURES?/g, 'DIGITALVENTURE')
            .replace(/Digital\s*Ventures?/gi, (m) => (m[0] === 'D' ? 'Digitalventure' : 'digitalventure'))
            .replace(/Jyotsnatech\s+Digitalventure(?:\s+Pvt\.?\s*Ltd\.?)?/gi, 'Jyotsnatech');
        return out.replace(/__BMASK_(\d+)__/g, (_, i) => masks[Number(i)]);
    };

    const normalizeDeep = (input) => {
        if (typeof input === 'string') return normalizeBrandString(input);
        if (Array.isArray(input)) return input.map(normalizeDeep);
        if (input && typeof input === 'object') {
            const copy = {};
            for (const [k, v] of Object.entries(input)) copy[k] = normalizeDeep(v);
            return copy;
        }
        return input;
    };

    db.all("SELECT key, value FROM settings WHERE key IN ('general', 'homeContent', 'contact', 'promo')", (sErr, rows) => {
        if (sErr || !Array.isArray(rows)) return;
        const defaultServicePaths = [
            '/services/email-marketing',
            '/services/web-development',
            '/services/php-database',
            '/services/domain-hosting'
        ];
        rows.forEach(r => {
            if (!r || !r.value) return;
            try {
                const parsed = JSON.parse(r.value);
                let normalized = normalizeDeep(parsed);
                if (r.key === 'homeContent' && normalized && normalized.pillars && Array.isArray(normalized.pillars.items)) {
                    normalized.pillars.items = normalized.pillars.items.map((item, idx) => {
                        if (!item || typeof item !== 'object') return item;
                        const nextLink = (!item.link || item.link === '/services') && defaultServicePaths[idx]
                            ? defaultServicePaths[idx]
                            : item.link;
                        return { ...item, link: nextLink };
                    });
                }
                const nextJson = JSON.stringify(normalized);
                if (nextJson !== r.value) {
                    db.run('UPDATE settings SET value = ? WHERE key = ?', [nextJson, r.key]);
                }
            } catch (_) {}
        });
    });

    db.all('SELECT id, company, pov_text FROM team', (tErr, tRows) => {
        if (tErr || !Array.isArray(tRows)) return;
        tRows.forEach(row => {
            const nextCompany = normalizeBrandString(row.company || '');
            const nextPov = normalizeBrandString(row.pov_text || '');
            if (nextCompany !== (row.company || '') || nextPov !== (row.pov_text || '')) {
                db.run('UPDATE team SET company = ?, pov_text = ? WHERE id = ?', [nextCompany, nextPov, row.id]);
            }
        });
    });

    db.all('SELECT id, quote FROM testimonials', (qErr, qRows) => {
        if (qErr || !Array.isArray(qRows)) return;
        qRows.forEach(row => {
            const nextQuote = normalizeBrandString(row.quote || '');
            if (nextQuote !== (row.quote || '')) {
                db.run('UPDATE testimonials SET quote = ? WHERE id = ?', [nextQuote, row.id]);
            }
        });
    });

    db.run(`UPDATE blog_posts SET author = 'Jyotsnatech Editorial' WHERE author LIKE '%Jyotsna Tech%'`);

    // One-time seed of initial career openings (does not re-add if admin later edits/deletes them)
    const CAREERS_SEED_KEY = 'seed_careers_initial_20261213';
    db.get('SELECT value FROM settings WHERE key = ?', [CAREERS_SEED_KEY], (seedErr, seedRow) => {
        if (seedErr || seedRow) return;
        const initialVacancies = [
            {
                title: 'Email Marketing Executive (Freshers Welcome)',
                department: 'Email Marketing & Growth',
                employment_type: 'Full-Time',
                location: 'Bhubaneswar / Hybrid',
                description: [
                    '<p>We are seeking an enthusiastic and detail-oriented <strong>Email Marketing Executive</strong> to join our digital growth and campaign operations team. <strong>Freshers with strong communication skills and an eagerness to learn are welcome to apply.</strong></p>',
                    '<p>You will assist in planning, executing, and monitoring permission-based email campaigns, improving audience engagement, and supporting healthy sender reputation across client domains.</p>',
                    '<h4>Key Responsibilities</h4>',
                    '<ul>',
                    '<li>Plan, schedule, and monitor bulk email campaigns and automated follow-up sequences.</li>',
                    '<li>Maintain clean list segmentation, suppression hygiene, and anti-spam compliance best practices.</li>',
                    '<li>Analyze delivery rates, opens, clicks, and bounce metrics to optimize campaign performance.</li>',
                    '<li>Coordinate with the deliverability engineering team on domain warm-up schedules and readiness checks.</li>',
                    '</ul>'
                ].join(''),
                requirements: [
                    '<ul>',
                    '<li>Freshers and entry-level graduates with strong written English and an interest in digital &amp; email marketing are encouraged to apply.</li>',
                    '<li>Basic familiarity with email marketing platforms, HTML email layouts, or spreadsheets is a plus.</li>',
                    '<li>Strong attention to detail for reviewing subject lines, campaign links, and audience lists prior to send.</li>',
                    '<li>Eagerness to learn email deliverability concepts including SPF, DKIM, and DMARC.</li>',
                    '</ul>'
                ].join('')
            },
            {
                title: 'PHP & MySQL Developer',
                department: 'Web & Backend Engineering',
                employment_type: 'Full-Time',
                location: 'Bhubaneswar / Hybrid',
                description: [
                    '<p>We are looking for a skilled <strong>PHP &amp; MySQL Developer</strong> to build, optimize, and maintain reliable web applications, administrative portals, and database-backed business systems.</p>',
                    '<p>You will collaborate closely with our engineering team on server-side PHP logic, relational MySQL database design, API integrations, and backend performance.</p>',
                    '<h4>Key Responsibilities</h4>',
                    '<ul>',
                    '<li>Develop clean, secure, and modular server-side PHP applications and web portals.</li>',
                    '<li>Design, maintain, and optimize MySQL relational schemas, queries, and indexes for high reliability.</li>',
                    '<li>Build and integrate REST APIs, webhooks, lead capture workflows, and SMTP relay connectors.</li>',
                    '<li>Troubleshoot backend bottlenecks, strengthen input/data security, and support production deployments.</li>',
                    '</ul>'
                ].join(''),
                requirements: [
                    '<ul>',
                    '<li>Hands-on programming proficiency in core PHP (OOP concepts, form processing, session security, and API integration).</li>',
                    '<li>Strong working knowledge of MySQL database architecture, complex queries, joins, and indexing.</li>',
                    '<li>Working familiarity with HTML5, CSS3, JavaScript, and Git or server hosting workflows.</li>',
                    '<li>Analytical problem-solving mindset with focus on clean, maintainable, well-structured code.</li>',
                    '</ul>'
                ].join('')
            }
        ];

        db.all('SELECT title FROM job_openings', (jobsErr, existingRows) => {
            if (jobsErr) return;
            const existingTitles = new Set((existingRows || []).map(r => String(r.title || '').trim().toLowerCase()));
            const toInsert = initialVacancies.filter(v => !existingTitles.has(v.title.toLowerCase()));
            const markDone = () => {
                db.run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [CAREERS_SEED_KEY, '1']);
            };
            if (toInsert.length === 0) {
                markDone();
                return;
            }
            const stmt = db.prepare('INSERT INTO job_openings (title, department, employment_type, location, description, requirements, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)');
            toInsert.forEach(v => {
                stmt.run([v.title, v.department, v.employment_type, v.location, v.description, v.requirements]);
            });
            stmt.finalize(markDone);
            console.log(`Seeded ${toInsert.length} initial career openings`);
        });
    });
});

module.exports = db;
