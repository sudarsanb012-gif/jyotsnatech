const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'jyotsna_tech_super_secret_production_key_998811';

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

        // Generate JWT
        const token = jwt.sign(
            { id: user.id, email: user.email, name: user.name },
            JWT_SECRET,
            { expiresIn: '1d' }
        );

        // Set cookie
        res.cookie('admin_token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 24 * 60 * 60 * 1000 // 1 day
        });

        res.json({
            success: true,
            token,
            user: { id: user.id, email: user.email, name: user.name }
        });
    });
});

// POST /api/admin/logout
router.post('/logout', (req, res) => {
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
        res.json({ authenticated: true, user: decoded });
    } catch (err) {
        res.json({ authenticated: false });
    }
});

// PUT /api/admin/account (Change credentials)
router.put('/account', requireAuth, (req, res) => {
    const { name, email, password } = req.body;
    const userId = req.user.id;

    if (!email) {
        return res.status(400).json({ success: false, error: 'Email is required' });
    }

    if (password) {
        if (password.length < 6) {
            return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
        }
        const salt = bcrypt.genSaltSync(10);
        const hash = bcrypt.hashSync(password, salt);
        db.run('UPDATE users SET name = ?, email = ?, password = ? WHERE id = ?', [name || req.user.name, email, hash, userId], function(err) {
            if (err) return res.status(500).json({ success: false, error: 'Database update failed' });
            res.json({ success: true, message: 'Account credentials updated successfully' });
        });
    } else {
        db.run('UPDATE users SET name = ?, email = ? WHERE id = ?', [name || req.user.name, email, userId], function(err) {
            if (err) return res.status(500).json({ success: false, error: 'Database update failed' });
            res.json({ success: true, message: 'Account details updated successfully' });
        });
    }
});

module.exports = { router, requireAuth };
