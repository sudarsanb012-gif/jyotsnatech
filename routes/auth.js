const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'jyotsna_tech_super_secret_production_key_998811';
const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
const TAB_CLOSE_GRACE_MS = 5000; // Distinguish browser refresh from closing tab

const activeSessions = new Map(); // sessionId -> { status, lastSeenMs, lastDbSyncMs }
const pendingCloseTimers = new Map(); // sessionId -> Timeout

function parseDbTimestamp(ts) {
    if (!ts) return 0;
    const str = String(ts).trim();
    const normalized = str.includes('T') ? str : str.replace(' ', 'T') + 'Z';
    const ms = Date.parse(normalized);
    return Number.isFinite(ms) ? ms : 0;
}

function getCookieOptions() {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/'
    };
}

function extractToken(req) {
    let token = req.cookies ? req.cookies.admin_token : null;
    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        token = req.headers.authorization.split(' ')[1];
    }
    return token;
}

function cancelPendingClose(sessionId) {
    if (!sessionId) return;
    const timer = pendingCloseTimers.get(sessionId);
    if (timer) {
        clearTimeout(timer);
        pendingCloseTimers.delete(sessionId);
    }
}

function revokeSession(sessionId) {
    if (!sessionId) return;
    cancelPendingClose(sessionId);
    activeSessions.set(sessionId, {
        status: 'logged_out',
        lastSeenMs: Date.now(),
        lastDbSyncMs: Date.now()
    });
    db.run(
        `UPDATE account_activity
         SET status = 'logged_out', logged_out_at = COALESCE(logged_out_at, CURRENT_TIMESTAMP)
         WHERE session_id = ? AND status != 'logged_out'`,
        [sessionId],
        (err) => {
            if (err) console.error('Failed to revoke session:', err.message);
        }
    );
}

function scheduleTabCloseRevoke(sessionId) {
    if (!sessionId) return;
    cancelPendingClose(sessionId);
    const timer = setTimeout(() => {
        pendingCloseTimers.delete(sessionId);
        revokeSession(sessionId);
    }, TAB_CLOSE_GRACE_MS);
    if (typeof timer.unref === 'function') timer.unref();
    pendingCloseTimers.set(sessionId, timer);
}

function validateSession(sessionId, touchActivity, callback) {
    if (!sessionId) return callback({ valid: false, reason: 'invalid' });
    if (touchActivity) {
        cancelPendingClose(sessionId);
    }

    const now = Date.now();
    const cached = activeSessions.get(sessionId);
    if (cached) {
        if (cached.status !== 'active') {
            return callback({ valid: false, reason: 'logged_out' });
        }
        if (now - cached.lastSeenMs > INACTIVITY_TIMEOUT_MS) {
            revokeSession(sessionId);
            return callback({ valid: false, reason: 'inactivity' });
        }
        if (touchActivity) {
            cached.lastSeenMs = now;
            if (now - (cached.lastDbSyncMs || 0) >= 15000) {
                cached.lastDbSyncMs = now;
                db.run(`UPDATE account_activity SET last_seen_at = CURRENT_TIMESTAMP WHERE session_id = ?`, [sessionId]);
            }
        }
        return callback({ valid: true, lastSeenMs: cached.lastSeenMs });
    }

    db.get(
        `SELECT status, last_seen_at, logged_in_at FROM account_activity WHERE session_id = ? ORDER BY id DESC LIMIT 1`,
        [sessionId],
        (err, row) => {
            if (err || !row || row.status !== 'active') {
                activeSessions.set(sessionId, { status: 'logged_out', lastSeenMs: 0, lastDbSyncMs: now });
                return callback({ valid: false, reason: 'logged_out' });
            }

            const lastSeenMs = parseDbTimestamp(row.last_seen_at || row.logged_in_at);
            if (!lastSeenMs || (now - lastSeenMs > INACTIVITY_TIMEOUT_MS)) {
                revokeSession(sessionId);
                return callback({ valid: false, reason: 'inactivity' });
            }

            const entry = {
                status: 'active',
                lastSeenMs: touchActivity ? now : lastSeenMs,
                lastDbSyncMs: now
            };
            activeSessions.set(sessionId, entry);
            if (touchActivity) {
                db.run(`UPDATE account_activity SET last_seen_at = CURRENT_TIMESTAMP WHERE session_id = ?`, [sessionId]);
            }
            return callback({ valid: true, lastSeenMs: entry.lastSeenMs });
        }
    );
}

const inactivitySweepTimer = setInterval(() => {
    const now = Date.now();
    for (const [sid, info] of activeSessions.entries()) {
        if (info.status === 'active' && (now - info.lastSeenMs > INACTIVITY_TIMEOUT_MS)) {
            revokeSession(sid);
        }
    }
}, 60 * 1000);
if (typeof inactivitySweepTimer.unref === 'function') inactivitySweepTimer.unref();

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
    // Session-only cookie (no maxAge/expires) so it never persists across full browser restarts
    res.cookie('admin_token', token, getCookieOptions());
}

function clearAuthCookie(res) {
    res.clearCookie('admin_token', getCookieOptions());
    res.clearCookie('admin_token');
}

// Middleware to protect routes
const requireAuth = (req, res, next) => {
    const token = extractToken(req);

    if (!token) {
        return res.status(401).json({ success: false, error: 'Unauthorized: No token provided', code: 'NO_TOKEN' });
    }

    let decoded;
    try {
        decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
        clearAuthCookie(res);
        return res.status(401).json({ success: false, error: 'Unauthorized: Invalid or expired token', code: 'TOKEN_INVALID' });
    }

    if (!decoded || !decoded.sessionId) {
        clearAuthCookie(res);
        return res.status(401).json({ success: false, error: 'Unauthorized: Invalid session', code: 'SESSION_INVALID' });
    }

    validateSession(decoded.sessionId, true, (result) => {
        if (!result.valid) {
            clearAuthCookie(res);
            const isInactive = result.reason === 'inactivity';
            return res.status(401).json({
                success: false,
                error: isInactive
                    ? 'Session expired after 15 minutes of inactivity. Please sign in again.'
                    : 'Unauthorized: Session has been logged out',
                code: isInactive ? 'SESSION_INACTIVE' : 'SESSION_REVOKED'
            });
        }
        req.user = decoded;
        next();
    });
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
        const now = Date.now();

        activeSessions.set(sessionId, {
            status: 'active',
            lastSeenMs: now,
            lastDbSyncMs: now
        });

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
            { expiresIn: '12h' }
        );

        setAuthCookie(res, token);

        res.json({
            success: true,
            token,
            inactivityTimeoutMs: INACTIVITY_TIMEOUT_MS,
            user: { id: user.id, email: user.email, name: user.name, sessionId }
        });
    });
});

// POST /api/admin/logout
router.post('/logout', (req, res) => {
    const token = extractToken(req);

    if (token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET, { ignoreExpiration: true });
            if (decoded && decoded.sessionId) {
                revokeSession(decoded.sessionId);
            }
        } catch (_) {}
    }

    clearAuthCookie(res);
    res.json({ success: true, message: 'Logged out successfully' });
});

// POST /api/admin/tab-close (Triggered on tab/window pagehide; auto-revokes if not reloaded within grace window)
router.post('/tab-close', (req, res) => {
    const token = extractToken(req);
    if (token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET, { ignoreExpiration: true });
            if (decoded && decoded.sessionId) {
                scheduleTabCloseRevoke(decoded.sessionId);
            }
        } catch (_) {}
    }
    res.status(200).json({ success: true });
});

// POST /api/admin/heartbeat (Keeps active session alive while user interacts within 15 min)
router.post('/heartbeat', requireAuth, (req, res) => {
    res.json({
        success: true,
        sessionId: req.user.sessionId,
        inactivityTimeoutMs: INACTIVITY_TIMEOUT_MS
    });
});

// GET /api/admin/check-auth
router.get('/check-auth', (req, res) => {
    const token = extractToken(req);
    if (!token) return res.json({ authenticated: false, code: 'NO_TOKEN' });

    let decoded;
    try {
        decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
        clearAuthCookie(res);
        return res.json({ authenticated: false, code: 'TOKEN_INVALID' });
    }

    if (!decoded || !decoded.sessionId) {
        clearAuthCookie(res);
        return res.json({ authenticated: false, code: 'SESSION_INVALID' });
    }

    validateSession(decoded.sessionId, true, (result) => {
        if (!result.valid) {
            clearAuthCookie(res);
            return res.json({
                authenticated: false,
                code: result.reason === 'inactivity' ? 'SESSION_INACTIVE' : 'SESSION_REVOKED'
            });
        }
        res.json({
            authenticated: true,
            user: decoded,
            inactivityTimeoutMs: INACTIVITY_TIMEOUT_MS
        });
    });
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

function getRecentAccountActivity(userId, currentSessionId, limit = 10) {
    return new Promise((resolve, reject) => {
        const safeLimit = Math.max(1, Math.min(25, Number(limit) || 10));
        const cutoffUtc = new Date(Date.now() - INACTIVITY_TIMEOUT_MS).toISOString().slice(0, 19).replace('T', ' ');

        // Automatically mark any other session idle for > 15 minutes as logged out
        db.run(
            `UPDATE account_activity
             SET status = 'logged_out', logged_out_at = COALESCE(logged_out_at, CURRENT_TIMESTAMP)
             WHERE user_id = ? AND status = 'active' AND session_id != ? AND COALESCE(last_seen_at, logged_in_at) < ?`,
            [userId, currentSessionId || '', cutoffUtc],
            () => {
                db.all(
                    `SELECT id, email, session_id, device_name, browser, os, device_type, ip_address, status, logged_in_at, last_seen_at, logged_out_at
                     FROM account_activity
                     WHERE user_id = ?
                     ORDER BY logged_in_at DESC, id DESC
                     LIMIT ?`,
                    [userId, safeLimit],
                    (err, rows) => {
                        if (err) return reject(err);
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
                        resolve(activity);
                    }
                );
            }
        );
    });
}

// GET /api/admin/account/activity (Last 10 login sessions & device activity)
router.get('/account/activity', requireAuth, async (req, res) => {
    try {
        const activity = await getRecentAccountActivity(req.user.id, req.user.sessionId || null, 10);
        res.json({ success: true, activity });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Failed to load account activity' });
    }
});

// POST /api/admin/account/activity/:id/logout (Sign out an active session)
router.post('/account/activity/:id/logout', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid session ID' });
    }

    db.get(
        'SELECT id, session_id, status FROM account_activity WHERE id = ? AND user_id = ?',
        [id, req.user.id],
        (err, row) => {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            if (!row) return res.status(404).json({ success: false, error: 'Login record not found' });

            const isCurrent = Boolean(req.user.sessionId && row.session_id === req.user.sessionId);
            if (row.session_id) {
                revokeSession(row.session_id);
            } else {
                db.run(
                    `UPDATE account_activity SET status = 'logged_out', logged_out_at = COALESCE(logged_out_at, CURRENT_TIMESTAMP) WHERE id = ?`,
                    [id]
                );
            }
            if (isCurrent) {
                res.clearCookie('admin_token', { ...getCookieOptions() });
            }
            res.json({ success: true, isCurrent, message: isCurrent ? 'Current session signed out' : 'Device session logged out' });
        }
    );
});

// DELETE /api/admin/account/activity/:id (Remove a login entry & revoke session if active)
router.delete('/account/activity/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid session ID' });
    }

    db.get(
        'SELECT id, session_id, status FROM account_activity WHERE id = ? AND user_id = ?',
        [id, req.user.id],
        (err, row) => {
            if (err) return res.status(500).json({ success: false, error: 'Database error' });
            if (!row) return res.status(404).json({ success: false, error: 'Login record not found' });
            if (req.user.sessionId && row.session_id === req.user.sessionId) {
                return res.status(400).json({ success: false, error: 'Use Log Out to end your active current session' });
            }

            if (row.session_id && row.status === 'active') {
                revokeSession(row.session_id);
            }
            db.run('DELETE FROM account_activity WHERE id = ? AND user_id = ?', [id, req.user.id], (delErr) => {
                if (delErr) return res.status(500).json({ success: false, error: 'Failed to remove login entry' });
                res.json({ success: true, message: 'Login entry removed from Account Activity' });
            });
        }
    );
});

module.exports = { router, requireAuth, getRecentAccountActivity };
