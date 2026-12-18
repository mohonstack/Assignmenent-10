/**
 * Centralized error handler — must be registered after all routes.
 *
 * Converts known error shapes (ApiError, Mongoose validation/cast/duplicate,
 * JWT errors, malformed JSON) into one consistent response:
 *   { success: false, message, errors? }
 *
 * Stack traces and internal messages are only exposed outside production.
 */
const env = require('../config/env');
const logger = require('../utils/logger');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = Number(err.statusCode || err.status) || 500;
  let message = err.message || 'Something went wrong';
  let errors = Array.isArray(err.errors) ? err.errors : [];

  switch (err.name) {
    case 'ValidationError': {
      // Mongoose document validation
      statusCode = 400;
      message = 'Validation failed';
      errors = Object.values(err.errors || {}).map((e) => e.message);
      break;
    }
    case 'CastError': {
      statusCode = 400;
      message = `Invalid value for "${err.path}"`;
      break;
    }
    case 'JsonWebTokenError': {
      statusCode = 401;
      message = 'Invalid token';
      break;
    }
    case 'TokenExpiredError': {
      statusCode = 401;
      message = 'Token expired';
      break;
    }
    default:
      break;
  }

  if (err.code === 11000) {
    // MongoDB duplicate key
    statusCode = 409;
    message = 'Duplicate value';
    errors = Object.keys(err.keyValue || {}).map((key) => `${key} already exists`);
  }

  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON in request body';
  }

  if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body is too large';
  }

  // Operational errors (ApiError, validation…) are expected → warn, no stack.
  // Unexpected 5xx → error level with stack (dev only in the response body).
  const isOperational = err.isOperational === true;
  const level = statusCode >= 500 && !isOperational ? 'error' : 'warn';
  logger[level](
    `${req.method} ${req.originalUrl} → ${statusCode}: ${message}`,
    level === 'error' && !env.IS_PRODUCTION ? err.stack : undefined
  );

  const body = { success: false, message };
  if (errors.length > 0) body.errors = errors;
  if (level === 'error' && !env.IS_PRODUCTION && err.stack) body.stack = err.stack;

  return res.status(statusCode).json(body);
}

module.exports = errorHandler;
