import { getUserById } from '../services/auth.service.js';
import jwt from 'jsonwebtoken';

export function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            error: {
                message: 'Authentication token is required'
            }
        });
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({
            error: {
                message: 'Invalid authorization header'
            }
        });
    }

    const secret = process.env.JWT_SECRET;

    if (!secret || secret.length < 32) {
        return res.status(500).json({
            error: {
                message: 'Authentication configuration error'
            }
        });
    }

    try {
        const decoded = jwt.verify(token, secret, {
            algorithms: ['HS256']
        });

        req.user = {
            id: decoded.sub
        };

        next();
    } catch (error) {
        return res.status(401).json({
            error: {
                message: 'Invalid or expired token'
            }
        });
    }
}
export async function requireCompanyAccess(req, res, next) {
    try {
        const user = await getUserById(req.user.id);
        if (!user || !['employee', 'admin'].includes(user.role)) {
            return res.status(403).json({ error: { message: 'Company account approval required' } });
        }
        req.user = user;
        next();
    } catch (error) {
        next(error);
    }
}

export function requireAdmin(req, res, next) {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: { message: 'HR administrator access required' } });
    }
    next();
}
