import express from 'express';

import {
    authenticateToken, requireCompanyAccess
} from '../middleware/auth.middleware.js';

import {
    askQuestion
} from '../controllers/question.controller.js';

const router = express.Router();

router.post('/ask', authenticateToken, requireCompanyAccess, askQuestion);

export default router;