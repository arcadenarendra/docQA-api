import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { getUserById } from '../src/services/auth.service.js';

vi.mock('../src/services/auth.service.js', () => ({ getUserById: vi.fn(), registerUser: vi.fn(), loginUser: vi.fn() }));
vi.mock('../src/queue/document.queue.js', () => ({ documentQueue: {} }));
vi.mock('../src/services/embedding.service.js', () => ({ generateQueryEmbedding: vi.fn().mockResolvedValue([1]) }));
vi.mock('../src/repositories/document.repository.js', () => ({ searchSimilarChunks: vi.fn().mockResolvedValue([]), createDocumentRecord: vi.fn(), updateDocumentStatus: vi.fn(), getDocumentStatus: vi.fn() }));
process.env.JWT_SECRET = 'local-test-signing-secret-with-32-characters';
const bearer = 'Bearer ' + jwt.sign({ sub: 'test-user' }, process.env.JWT_SECRET);

describe('company access', () => {
    it.each([['pending', 403], ['employee', 403], ['admin', 400]])('checks %s before accepting a file', async (role, status) => {
        getUserById.mockResolvedValue({ id: 'test-user', role });
        const result = await request(app).post('/api/v1/documents/upload').set('Authorization', bearer);
        expect(result.status).toBe(status);
    });
    it.each([['pending', 403], ['employee', 200], ['admin', 200]])('checks %s before answering', async (role, status) => {
        getUserById.mockResolvedValue({ id: 'test-user', role });
        const result = await request(app).post('/api/v1/questions/ask').set('Authorization', bearer).send({ question: 'How much leave?' });
        expect(result.status).toBe(status);
    });
});
