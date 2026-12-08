
import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';

import app from '../src/app.js';

vi.mock('../src/queue/document.queue.js', () => ({ documentQueue: {} }));

describe('API Health Check', () => {
    it('serves the frontend and its script', async () => {
        const page = await request(app).get('/').expect(200);
        expect(page.text).toContain('<title>Ai assistant</title>');
        await request(app).get('/desk.js').expect(200).expect('Content-Type', /javascript/);
    });
    it('should return 200 when the API is healthy.', async () => {
        const response = await request(app).get('/health');

        expect(response.status).toBe(200);
        expect(response.body.status).toBe('ok');
    });

    it('should return 404 for an unknown route', async () => {
        const response = await request(app).get('/invalid');

        expect(response.status).toBe(404);
        expect(response.body.error.message).toBe('Route not found');
    });
});
