
import redisConnection from '../config/redis.js';

try {
    const response = await redisConnection.ping();

    console.log('Redis connection test:', response);
} catch (error) {
    console.error('Redis test failed:', error.message);
    process.exitCode = 1;
} finally {
    await redisConnection.quit();
}
