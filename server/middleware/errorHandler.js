/**
 * Centralized global error handling middleware for Express APIs.
 * Returns consistent error payloads and formats validation/cast errors cleanly.
 */
const errorHandler = (err, req, res, next) => {
  let statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  let message = err.message;

  // Handle specific Mongoose validation or parsing errors
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors).map(val => val.message).join(', ');
  } else if (err.name === 'CastError') {
    statusCode = 404;
    message = `Resource not found with id of ${err.value}`;
  } else if (err.code === 11000) {
    statusCode = 400;
    message = 'Duplicate field value entered';
  } else if (err.code === 'LIMIT_FILE_SIZE') {
    // Multer: file too large
    statusCode = 400;
    message = 'File is too large. Maximum allowed size is 5 MB.';
  } else if (err.message && err.message.includes('Invalid file type')) {
    // Multer: wrong MIME type (thrown in our fileFilter)
    statusCode = 400;
    message = err.message;
  }

  res.status(statusCode).json({
    success: false,
    message,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack
  });
};

export default errorHandler;
