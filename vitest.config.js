import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        env: {
            DATABASE_URL: 'postgres://test:test@127.0.0.1:5432/test',
            GEMINI_API_KEY: 'test-key'
        }
    }
});
