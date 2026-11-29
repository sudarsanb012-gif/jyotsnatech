const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'jyotsna_tech_super_secret_production_key_998811';

function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    let ip = (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) || req.ip || (req.socket && req.socket.remoteAddress) || 'Unknown';
    if (ip === '::1' || ip === '::ffff:127.0.0.1') {
        ip = '127.0.0.1 (Localhost)';
    } else if (ip.startsWith('::ffff:')) {
        ip = ip.slice(7);
    }
    return ip;
}

function parseUserAgent(uaString) {
    const ua = String(uaString || '');
    let browser = 'Unknown Browser';
    if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
    else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
    else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Google Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Mozilla Firefox';
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Apple Safari';

    let os = 'Unknown OS';
    let deviceType = 'Desktop';

    if (/iPhone/i.test(ua)) {
        os = 'iOS (iPhone)';
        deviceType = 'Mobile';
    } else if (/iPad/i.test(ua)) {
        os = 'iPadOS';
        deviceType = 'Tablet';
    } else if (/Android/i.test(ua)) {
        os = 'Android';
        deviceType = /Mobile/i.test(ua) ? 'Mobile' : 'Tablet';
    } else if (/Windows NT 10\.0/i.test(ua)) {
        os = 'Windows 10/11';
    } else if (/Windows/i.test(ua)) {
        os = 'Windows';
    } else if (/Macintosh|Mac OS X/i.test(ua)) {
        os = 'macOS';
    } else if (/Linux/i.test(ua)) {
        os = 'Linux';
    }

    const deviceName = `${browser} on ${os}`;
    return { browser, os, deviceType, deviceName, userAgent: ua.slice(0, 300) };
}

function setAuthCookie(res, token) {
    res.cookie('admin_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000 // 1 day
    });
}

// Middleware to protect routes
const requireAuth = (req, res, next) => {
    let token = req.cookies ? req.cookies.admin_token : null;

    // Also check Authorization header for flexibility
    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
        return res.status(401).json({ success: false, error: 'Unauthorized: No token provided' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Invalid or expired token' });
    }
};

// POST /api/admin/login
router.post('/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ success: false, error: 'Email and password are required' });
    }

    db.get('SELECT * FROM users WHERE email = ?', [email], (err, user) => {
        if (err) return res.status(500).json({ success: false, error: 'Database error' });
        if (!user) return res.status(401).json({ success: false, error: 'Invalid email or password' });

        const isMatch = bcrypt.compareSync(password, user.password);
        if (!isMatch) return res.status(401).json({ success: false, error: 'Invalid email or password' });

        const sessionId = crypto.randomBytes(16).toString('hex');
        const deviceInfo = parseUserAgent(req.headers['user-agent']);
        const clientIp = getClientIp(req);

        // Log login activity
        db.run(
            `INSERT INTO account_activity (user_id, email, session_id, device_name, browser, os, device_type, ip_address, user_agent, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
            [user.id, user.email, sessionId, deviceInfo.deviceName, deviceInfo.browser, deviceInfo.os, deviceInfo.deviceType, clientIp, deviceInfo.userAgent],
            (logErr) => {
                if (logErr) console.error('Failed to record account activity:', logErr.message);
            }
        );

        // Generate JWT
        const token = jwt.sign(
            { id: user.id, email: user.email, name: user.name, sessionId },
            JWT_SECRET,
            { expiresIn: '1d' }
        );

        setAuthCookie(res, token);

        res.json({
            success: true,
            token,
            user: { id: user.id, email: user.email, name: user.name, sessionId }
        });
    });
});

// POST /api/admin/logout
router.post('/logout', (req, res) => {
    let token = req.cookies ? req.cookies.admin_token : null;
    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        token = req.headers.authorization.split(' ')[1];
    }

    if (token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            if (decoded && decoded.sessionId) {
                db.run(
                    `UPDATE account_activity SET status = 'logged_out', logged_out_at = CURRENT_TIMESTAMP WHERE session_id = ?`,
                    [decoded.sessionId]
                );
            }
        } catch (_) {}
    }

    res.clearCookie('admin_token');
    res.json({ success: true, message: 'Logged out successfully' });
});

// GET /api/admin/check-auth
router.get('/check-auth', (req, res) => {
    let token = req.cookies ? req.cookies.admin_token : null;
    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        token = req.headers.authorization.split(' ')[1];
    }

    if (!token) return res.json({ authenticated: false });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded && decoded.sessionId) {
            db.run(`UPDATE account_activity SET last_seen_at = CURRENT_TIMESTAMP WHERE session_id = ?`, [decoded.sessionId]);
        }
        res.json({ authenticated: true, user: decoded });
    } catch (err) {
        res.json({ authenticated: false });
    }
});

// PUT /api/admin/account (Change credentials & password with old password verification)
router.put('/account', requireAuth, (req, res) => {
    const { name, email, oldPassword, newPassword, confirmPassword, password } = req.body;
    const userId = req.user.id;
    const nextPassword = newPassword !== undefined ? newPassword : password;
    const wantsPasswordChange = Boolean(oldPassword || nextPassword || confirmPassword);

    if (!email || !String(email).trim()) {
        return res.status(400).json({ success: false, error: 'Email is required' });
    }

    const cleanName = String(name || req.user.name || 'Administrator').trim();
    const cleanEmail = String(email).trim();

    if (!wantsPasswordChange) {
        return db.run(
            'UPDATE users SET name = ?, email = ? WHERE id = ?',
            [cleanName, cleanEmail, userId],
            function(err) {
                if (err) {
                    if (err.message && err.message.includes('UNIQUE')) {
                        return res.status(400).json({ success: false, error: 'Email address is already in use' });
                    }
                    return res.status(500).json({ success: false, error: 'Database update failed' });
                }
                const updatedToken = jwt.sign(
                    { id: userId, email: cleanEmail, name: cleanName, sessionId: req.user.sessionId },
                    JWT_SECRET,
                    { expiresIn: '1d' }
                );
                setAuthCookie(res, updatedToken);
                res.json({ success: true, message: 'Account details updated successfully' });
            }
        );
    }

    if (!oldPassword) {
        return res.status(400).json({
            success: false,
            error: 'Current (old) password is required to change your password. Password was not changed.'
        });
    }

    if (!nextPassword) {
        return res.status(400).json({
            success: false,
            error: 'Please enter a new password.'
        });
    }

    if (String(nextPassword).length < 6) {
        return res.status(400).json({
            success: false,
            error: 'New password must be at least 6 characters long.'
        });
    }

    if (confirmPassword !== undefined && nextPassword !== confirmPassword) {
        return res.status(400).json({
            success: false,
            error: 'New password and confirmation password do not match.'
        });
    }

    db.get('SELECT * FROM users WHERE id = ?', [userId], (err, user) => {
        if (err || !user) {
            return res.status(500).json({ success: false, error: 'Unable to verify account credentials' });
        }

        const oldMatches = bcrypt.compareSync(oldPassword, user.password);
        if (!oldMatches) {
            return res.status(400).json({
                success: false,
                error: 'Current (old) password does not match our records. Password was not changed.'
            });
        }

        const newMatchesOld = bcrypt.compareSync(nextPassword, user.password);
        if (newMatchesOld) {
            return res.status(400).json({
                success: false,
                error: 'New password matches your current (old) password. Please choose a different new password.'
            });
        }

        const salt = bcrypt.genSaltSync(10);
        const hash = bcrypt.hashSync(nextPassword, salt);

        db.run(
            'UPDATE users SET name = ?, email = ?, password = ? WHERE id = ?',
            [cleanName, cleanEmail, hash, userId],
            function(updateErr) {
                if (updateErr) {
                    if (updateErr.message && updateErr.message.includes('UNIQUE')) {
                        return res.status(400).json({ success: false, error: 'Email address is already in use' });
                    }
                    return res.status(500).json({ success: false, error: 'Database update failed' });
                }

                const updatedToken = jwt.sign(
                    { id: userId, email: cleanEmail, name: cleanName, sessionId: req.user.sessionId },
                    JWT_SECRET,
                    { expiresIn: '1d' }
                );
                setAuthCookie(res, updatedToken);

                res.json({ success: true, message: 'Credentials and password updated successfully' });
            }
        );
    });
});

// GET /api/admin/account/activity (Login sessions & device activity)
router.get('/account/activity', requireAuth, (req, res) => {
    const userId = req.user.id;
    const currentSessionId = req.user.sessionId || null;

    if (currentSessionId) {
        db.run(`UPDATE account_activity SET last_seen_at = CURRENT_TIMESTAMP WHERE session_id = ?`, [currentSessionId]);
    }

    db.all(
        `SELECT id, email, session_id, device_name, browser, os, device_type, ip_address, status, logged_in_at, last_seen_at, logged_out_at
         FROM account_activity
         WHERE user_id = ?
         ORDER BY logged_in_at DESC, id DESC
         LIMIT 25`,
        [userId],
        (err, rows) => {
            if (err) {
                return res.status(500).json({ success: false, error: 'Failed to load account activity' });
            }

            const activity = (rows || []).map(row => ({
                id: row.id,
                email: row.email,
                device_name: row.device_name || 'Unknown Device',
                browser: row.browser || 'Unknown Browser',
                os: row.os || 'Unknown OS',
                device_type: row.device_type || 'Desktop',
                ip_address: row.ip_address || 'Unknown',
                status: row.status || 'active',
                isCurrent: Boolean(currentSessionId && row.session_id === currentSessionId),
                logged_in_at: row.logged_in_at,
                last_seen_at: row.last_seen_at,
                logged_out_at: row.logged_out_at
            }));

            res.json({ success: true, activity });
        }
    );
});

module.exports = { router, requireAuth };
