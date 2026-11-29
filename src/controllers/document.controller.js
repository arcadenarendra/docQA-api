
import { unlink } from 'node:fs/promises';

import { documentQueue } from '../queue/document.queue.js';

import {
    createDocumentRecord,
    updateDocumentStatus
} from '../repositories/document.repository.js';

export async function uploadDocument(req, res, next) {
    if (!req.file) {
        return res.status(400).json({
            error: {
                message: 'Please upload a PDF document'
            }
        });
    }

    let documentId;

    try {
        // 1. Create document record in PostgreSQL
        const document = await createDocumentRecord({
            userId: req.user.id,
            originalName: req.file.originalname,
            storedName: req.file.filename,
            fileSize: req.file.size
        });

        documentId = document.documentId;

        // 2. Add background processing job to BullMQ
        const job = await documentQueue.add(
            'process-document',
            {
                documentId,
                userId: req.user.id,
                filePath: req.file.path,
                originalName: req.file.originalname,
                storedName: req.file.filename,
                fileSize: req.file.size
            }
        );

        // 3. Return immediately without waiting for PDF processing
        return res.status(202).json({
            message: 'Document uploaded and queued for processing',
            document: {
                id: documentId,
                status: 'uploaded'
            },
            job: {
                id: job.id,
                status: 'queued'
            }
        });

    } catch (error) {
        // Mark the document as failed if it was already created.
        if (documentId) {
            try {
                await updateDocumentStatus(
                    documentId,
                    req.user.id,
                    'failed'
                );
            } catch (statusError) {
                console.error(
                    'Failed to update document status:',
                    statusError.message
                );
            }
        }

        // Delete the temporary PDF if queueing failed.
        try {
            await unlink(req.file.path);
        } catch (cleanupError) {
            if (cleanupError.code !== 'ENOENT') {
                console.error(
                    'Failed to delete uploaded PDF:',
                    cleanupError.message
                );
            }
        }

        next(error);
    }
}


import { getDocumentStatus } from '../repositories/document.repository.js';

export async function getDocumentStatusController(req, res, next) {
    try {
        const { documentId } = req.params;

        const document = await getDocumentStatus(
            documentId,
            req.user.id
        );

        if (!document) {
            return res.status(404).json({
                error: {
                    message: 'Document not found'
                }
            });
        }

        return res.status(200).json({
            document: {
                id: document.id,
                originalName: document.original_name,
                pageCount: document.page_count,
                status: document.status,
                totalChunks: document.total_chunks,
                createdAt: document.created_at,
                updatedAt: document.updated_at
            }
        });
    } catch (error) {
        next(error);
    }
}
