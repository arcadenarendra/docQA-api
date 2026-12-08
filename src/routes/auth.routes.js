import express from 'express';

import {
    register,
    login,
    getMe
} from '../controllers/auth.controller.js';

import { pool } from '../db/pool.js';
import { z } from 'zod';
import { authenticateToken, requireCompanyAccess, requireAdmin } from '../middleware/auth.middleware.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);

router.get('/me', authenticateToken, getMe);

router.use('/requests', authenticateToken, requireCompanyAccess, requireAdmin);

router.get('/requests', async (req, res) => {
    const { rows } = await pool.query(
        "SELECT id, email, created_at FROM users WHERE role = 'pending' ORDER BY created_at, id LIMIT 100"
    );
    res.json({ requests: rows });
});

router.post('/requests/:id/approve', async (req, res) => {
    if (!z.uuid().safeParse(req.params.id).success) {
        return res.status(400).json({ error: { message: 'Invalid account ID' } });
    }
    const result = await pool.query(
        "UPDATE users SET role = 'employee' WHERE id = $1 AND role = 'pending' RETURNING email",
        [req.params.id]
    );
    if (!result.rowCount) {
        return res.status(409).json({ error: { message: 'This request is no longer pending. Refresh the inbox.' } });
    }
    res.json({ email: result.rows[0].email });
});

export default router;