import { unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { it, expect, vi } from 'vitest';
import app from '../src/app.js';
import { gemini } from '../src/config/gemini.js';
import { documentQueue } from '../src/queue/document.queue.js';
import * as repository from '../src/repositories/document.repository.js';
import { processDocument } from '../src/services/document-processing.service.js';

vi.mock('../src/services/auth.service.js', () => ({
    registerUser: vi.fn(),
    loginUser: vi.fn(),
    getUserById: async id => ({ id, role: id })
}));
vi.mock('../src/config/gemini.js', () => ({
    gemini: { models: { embedContent: vi.fn(), generateContent: vi.fn() } }
}));
vi.mock('../src/queue/document.queue.js', () => ({
    documentQueue: { add: vi.fn().mockResolvedValue({ id: 'job-1' }) }
}));
vi.mock('../src/repositories/document.repository.js', () => ({
    createDocumentRecord: vi.fn(),
    updateDocumentStatus: vi.fn(),
    getDocumentStatus: vi.fn(),
    saveDocumentWithChunks: vi.fn(),
    searchSimilarChunks: vi.fn()
}));

it('uploads a real PDF, processes its queued payload and answers with a source', async () => {
    const secret = 'isolated-flow-test-secret-with-32-characters';
    vi.stubEnv('JWT_SECRET', secret);
    const auth = role => 'Bearer ' + jwt.sign({ sub: role }, secret);
    const id = 'd31a66aa-2d5f-4b22-ad57-16f9dc294379';
    const name = 'demo-leave-policy.pdf';
    const fixture = fileURLToPath(new URL('./fixtures/' + name, import.meta.url));
    repository.createDocumentRecord.mockResolvedValue({ documentId: id });
    repository.saveDocumentWithChunks.mockResolvedValue({ documentId: id, status: 'completed', totalChunks: 1 });
    repository.getDocumentStatus.mockResolvedValue({ id, status: 'completed', original_name: name });
    gemini.models.embedContent.mockResolvedValue({ embeddings: [{ values: Array(768).fill(1) }] });

    try {
        await request(app).post('/api/v1/documents/upload')
            .set('Authorization', auth('admin')).attach('document', fixture).expect(202);
        const [jobName, job] = documentQueue.add.mock.lastCall;
        expect(jobName).toBe('process-document');
        expect(job.documentId).toBe(id);
        await expect(processDocument(job)).resolves.toMatchObject({ status: 'completed' });
        const [[, chunks]] = repository.saveDocumentWithChunks.mock.calls;
        expect(chunks).toHaveLength(1);
        expect(chunks[0].text).toContain('seven days');
        const status = await request(app).get('/api/v1/documents/' + id + '/status')
            .set('Authorization', auth('admin')).expect(200);
        expect(status.body.document.status).toBe('completed');

        repository.searchSimilarChunks.mockResolvedValue([{
            document_id: id, original_name: name, chunk_index: 0,
            content: chunks[0].text, similarity: 0.95
        }]);
        gemini.models.generateContent.mockResolvedValue({ text: 'Employees may carry forward seven days.' });
        const result = await request(app).post('/api/v1/questions/ask')
            .set('Authorization', auth('employee'))
            .send({ question: 'How many days of annual leave can I carry forward?' }).expect(200);
        expect(gemini.models.generateContent.mock.lastCall[0].contents).toContain('seven days');
        expect(result.body.answer).toContain('seven days');
        expect(result.body.sources[0]).toMatchObject({ documentId: id, documentName: name });
    } finally {
        const filePath = documentQueue.add.mock.lastCall?.[1].filePath;
        if (filePath) await unlink(filePath);
        vi.unstubAllEnvs();
    }
});
