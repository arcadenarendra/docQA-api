
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';

import questionRoutes from './routes/question.routes.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import errorHandler from './middleware/error.middleware.js';
import documentRoutes from './routes/document.routes.js';

const app = express();

// Security and middleware
app.use(helmet({
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } }
}));
if (process.env.NODE_ENV !== 'production') app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));

// API routes
app.use('/health', healthRoutes);
app.use('/api/v1', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/documents', documentRoutes);
app.use('/api/v1/questions', questionRoutes);

// 404 handler
app.use((req, res, next) => {
    const error = new Error('Route not found');
    error.statusCode = 404;
    next(error);
});

// Global error handler (must be last)
app.use(errorHandler);

export default app;
