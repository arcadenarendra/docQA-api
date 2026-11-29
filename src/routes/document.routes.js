
import express from 'express';

import { uploadPdf } from '../middleware/upload.middleware.js';
import { authenticateToken } from '../middleware/auth.middleware.js';

import {
    uploadDocument,
    getDocumentStatusController
} from '../controllers/document.controller.js';

const router = express.Router();

// Upload a PDF
router.post(
    '/upload',
    authenticateToken,
    uploadPdf,
    uploadDocument
);

// Check document processing status
router.get(
    '/:documentId/status',
    authenticateToken,
    getDocumentStatusController
);

export default router;
