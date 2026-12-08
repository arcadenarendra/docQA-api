import { MulterError } from 'multer';

const errorHandler = (err, req, res, next) => {
    const statusCode = err instanceof MulterError
        ? (err.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
        : Number(err.statusCode || err.status) || 500;

    if (statusCode >= 500) {
        console.error('Server Error:', err);
    }

    res.status(statusCode).json({
        error: {
            message:
                statusCode >= 500
                    ? 'Internal server error'
                    : err.message
        }
    });
};

export default errorHandler;
