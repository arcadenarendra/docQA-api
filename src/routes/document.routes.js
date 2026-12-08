
import express from 'express';
import { z } from 'zod';
import { listCompanyDocuments, removeCompanyDocument } from '../repositories/document.repository.js';

import { uploadPdf } from '../middleware/upload.middleware.js';
import { authenticateToken, requireCompanyAccess, requireAdmin } from '../middleware/auth.middleware.js';

import {
    uploadDocument,
    getDocumentStatusController
} from '../controllers/document.controller.js';

const router = express.Router();

router.get('/', authenticateToken, requireCompanyAccess, requireAdmin, async (req, res) => {
    res.json({ documents: await listCompanyDocuments() });
});

router.delete('/:documentId', authenticateToken, requireCompanyAccess, requireAdmin, async (req, res) => {
    if (!z.uuid().safeParse(req.params.documentId).success) {
        return res.status(400).json({ error: { message: 'Invalid document ID' } });
    }
    if (!await removeCompanyDocument(req.params.documentId)) {
        return res.status(409).json({ error: { message: 'Document unavailable or still processing. Refresh the library.' } });
    }
    res.json({ removed: true });
});

// Upload a PDF
router.post(
    '/upload',
    authenticateToken,
    requireCompanyAccess,
    requireAdmin,
    uploadPdf,
    uploadDocument
);

// Check document processing status
router.get(
    '/:documentId/status',
    authenticateToken,
    requireCompanyAccess,
    requireAdmin,
    getDocumentStatusController
);

export default router;
