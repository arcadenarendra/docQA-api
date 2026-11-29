
import { documentQueue } from '../queue/document.queue.js';

try {
    const job = await documentQueue.add('test-document', {
        message: 'Testing BullMQ with Redis'
    });

    console.log('Job added successfully');
    console.log('Job ID:', job.id);
    console.log('Job name:', job.name);
    console.log('Job data:', job.data);

    const state = await job.getState();
    console.log('Job state:', state);

} catch (error) {
    console.error('Queue test failed:', error.message);
    process.exitCode = 1;
} finally {
    await documentQueue.close();
}
