
import 'dotenv/config';

import app from './app.js';
import { env } from './config/env.js';
import { documentQueue } from './queue/document.queue.js';
import { pool } from './db/pool.js';

if ((process.env.JWT_SECRET?.length ?? 0) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters');
}

const server = app.listen(env.PORT, () => {
    console.log(`Server running on port ${env.PORT}`);
});

function shutdown() {
    server.close(async () => {
        await Promise.allSettled([documentQueue.close(), pool.end()]);
    });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
