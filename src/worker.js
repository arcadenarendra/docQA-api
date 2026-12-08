
import { updateDocumentStatus } from './repositories/document.repository.js';
import { Worker } from 'bullmq';
import { unlink } from 'node:fs/promises';

import redisConnection from './config/redis.js';
import { processDocument } from './services/document-processing.service.js';
import { pool } from './db/pool.js';

const documentWorker = new Worker(
    'document-processing',
    async (job) => {
        console.log(`Processing document job: ${job.id}`);

        const result = await processDocument(job.data);

        console.log(`Document processed successfully: ${job.id}`);

        return result;
    },
    {
        connection: redisConnection,
        concurrency: 2
    }
);

documentWorker.on('completed', async (job, result) => {
    console.log(`Job ${job.id} completed:`, result);

    try {
        await unlink(job.data.filePath);
        console.log(`Temporary PDF deleted for job ${job.id}`);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            console.error('PDF cleanup failed:', error.message);
        }
    }
});


documentWorker.on('failed', async (job, error) => {
    console.error(
        `Job ${job?.id} failed:`,
        error.message
    );

    if (!job) return;

    const maxAttempts = job.opts.attempts ?? 1;

    // Only mark failed after all retry attempts are exhausted.
    if (job.attemptsMade < maxAttempts) {
        console.log(
            `Job ${job.id} will be retried. Attempt ${job.attemptsMade}/${maxAttempts}`
        );
        return;
    }

    try {
        await updateDocumentStatus(
            job.data.documentId,
            job.data.userId,
            'failed'
        );

        console.log(
            `Document ${job.data.documentId} marked as failed`
        );
    } catch (statusError) {
        console.error(
            'Could not update failed document status:',
            statusError.message
        );
    }

    try {
        await unlink(job.data.filePath);
        console.log(`Temporary PDF deleted for job ${job.id}`);
    } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') {
            console.error(
                'Failed to delete PDF:',
                cleanupError.message
            );
        }
    }
});

documentWorker.on('error', error => {
    console.error('Document worker error:', error.message);
});

async function shutdown() {
    await documentWorker.close();
    redisConnection.disconnect();
    await pool.end();
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
