const chalk = require('chalk');
const { formatError } = require('../utils/responseFormatter');

/**
 * Custom API Error Class
 */
class ApiError extends Error {
  constructor(statusCode, message, code = null, details = null) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code || `ERROR_${statusCode}`;
    this.details = details;
    this.isOperational = true; // Distinguishes operational errors from programming errors
    
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Common API Error Types
 */
const ApiErrors = {
  // 400 Bad Request
  BAD_REQUEST: (message = 'Bad request', details = null) => 
    new ApiError(400, message, 'BAD_REQUEST', details),
  
  INVALID_PARAMETER: (param, message = null) => 
    new ApiError(400, message || `Invalid parameter: ${param}`, 'INVALID_PARAMETER'),
  
  MISSING_PARAMETER: (param) => 
    new ApiError(400, `Missing required parameter: ${param}`, 'MISSING_PARAMETER'),
  
  INVALID_PAGINATION: (message = 'Invalid pagination parameters') => 
    new ApiError(400, message, 'INVALID_PAGINATION'),
  
  INVALID_DATE_FORMAT: (message = 'Invalid date format. Use ISO 8601 format') => 
    new ApiError(400, message, 'INVALID_DATE_FORMAT'),
  
  INVALID_DATE_RANGE: (message = 'start_date must be before end_date') => 
    new ApiError(400, message, 'INVALID_DATE_RANGE'),
  
  // 404 Not Found
  NOT_FOUND: (resource = 'Resource', id = null) => 
    new ApiError(404, `${resource}${id ? ` with ID ${id}` : ''} not found`, 'NOT_FOUND'),
  
  ROUTE_NOT_FOUND: (method, path) => 
    new ApiError(404, `Route ${method} ${path} not found`, 'ROUTE_NOT_FOUND'),
  
  // 422 Unprocessable Entity
  VALIDATION_ERROR: (message, details = null) => 
    new ApiError(422, message, 'VALIDATION_ERROR', details),
  
  // 500 Internal Server Error
  DATABASE_ERROR: (message = 'Database operation failed') => 
    new ApiError(500, message, 'DATABASE_ERROR'),
  
  INTERNAL_ERROR: (message = 'Internal server error') => 
    new ApiError(500, message, 'INTERNAL_SERVER_ERROR')
};

/**
 * Express Error Handler Middleware
 */
function errorHandler(err, req, res, next) {
  // Log error details (with sensitive info filtering)
  const logError = {
    timestamp: new Date().toISOString(),
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    error: {
      name: err.name,
      message: err.message,
      code: err.code,
      statusCode: err.statusCode,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    }
  };

  // Color-coded console logging
  if (err.statusCode >= 500) {
    console.error(chalk.red('❌ API Server Error:'), JSON.stringify(logError, null, 2));
  } else if (err.statusCode >= 400) {
    console.warn(chalk.yellow('⚠️  API Client Error:'), JSON.stringify(logError, null, 2));
  } else {
    console.log(chalk.blue('ℹ️  API Info:'), JSON.stringify(logError, null, 2));
  }

  // Determine response details
  let statusCode = 500;
  let errorCode = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred';
  let details = null;

  if (err instanceof ApiError) {
    // Custom API errors
    statusCode = err.statusCode;
    errorCode = err.code;
    message = err.message;
    details = err.details;
  } else if (err.name === 'ValidationError') {
    // Mongoose/database validation errors
    statusCode = 422;
    errorCode = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = err.errors;
  } else if (err.name === 'SyntaxError' && err.status === 400) {
    // JSON parsing errors
    statusCode = 400;
    errorCode = 'INVALID_JSON';
    message = 'Invalid JSON in request body';
  } else if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
    // Network/connection errors
    statusCode = 503;
    errorCode = 'SERVICE_UNAVAILABLE';
    message = 'External service unavailable';
  } else if (err.statusCode || err.status) {
    // Generic HTTP errors with status codes
    statusCode = err.statusCode || err.status;
    errorCode = `ERROR_${statusCode}`;
    message = err.message || message;
  }

  // Don't expose internal errors in production
  if (statusCode === 500 && process.env.NODE_ENV === 'production') {
    message = 'Internal server error';
    details = null;
  }

  // Send error response
  res.status(statusCode).json(
    formatError(message, errorCode, statusCode, details)
  );
}

/**
 * Async Error Handler Wrapper
 * Wraps async route handlers to catch errors
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * 404 Handler Middleware
 */
function notFoundHandler(req, res, next) {
  const error = ApiErrors.ROUTE_NOT_FOUND(req.method, req.originalUrl);
  next(error);
}

/**
 * Request Timeout Handler
 */
function timeoutHandler(timeout = 30000) {
  return (req, res, next) => {
    req.setTimeout(timeout, () => {
      const error = new ApiError(408, 'Request timeout', 'REQUEST_TIMEOUT');
      next(error);
    });
    next();
  };
}

/**
 * Rate Limiting Error Handler
 */
function rateLimitHandler(message = 'Too many requests') {
  return new ApiError(429, message, 'RATE_LIMIT_EXCEEDED');
}

/**
 * Database Connection Error Handler
 */
function handleDatabaseError(operation, error) {
  console.error(chalk.red(`❌ Database ${operation} failed:`), error.message);
  
  if (error.code === 'SQLITE_BUSY') {
    return ApiErrors.DATABASE_ERROR('Database is busy, please try again');
  } else if (error.code === 'SQLITE_LOCKED') {
    return ApiErrors.DATABASE_ERROR('Database is locked, please try again');
  } else if (error.code === 'SQLITE_CORRUPT') {
    return ApiErrors.DATABASE_ERROR('Database corruption detected');
  } else if (error.message.includes('no such table')) {
    return ApiErrors.DATABASE_ERROR('Required database table not found');
  } else if (error.message.includes('UNIQUE constraint')) {
    return ApiErrors.VALIDATION_ERROR('Duplicate record found');
  }
  
  return ApiErrors.DATABASE_ERROR(`Database ${operation} failed`);
}

/**
 * Express Middleware for Global Error Catching
 */
function globalErrorCatcher() {
  // Catch unhandled promise rejections
  process.on('unhandledRejection', (reason, promise) => {
    console.error(chalk.red('🚨 Unhandled Promise Rejection:'), reason);
    // Log the promise for debugging
    console.error('Promise:', promise);
  });

  // Catch uncaught exceptions
  process.on('uncaughtException', (error) => {
    console.error(chalk.red('🚨 Uncaught Exception:'), error);
    // In production, we might want to exit gracefully
    if (process.env.NODE_ENV === 'production') {
      console.error('Shutting down due to uncaught exception...');
      process.exit(1);
    }
  });
}

/**
 * Health Check Error Handler
 */
function checkApiHealth(dbOrRepository) {
  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    database: 'unknown'
  };

  try {
    if (!dbOrRepository) {
      health.database = 'disconnected';
    } else if (typeof dbOrRepository.create === 'function') {
      // It's a repository - check if it has a connection manager
      if (dbOrRepository.connectionManager) {
        // MongoDB repository
        health.database = dbOrRepository.connectionManager.isConnected ? 'connected' : 'disconnected';
        health.database_type = 'mongodb';
      } else {
        // Assume it's connected if it's a repository
        health.database = 'connected';
        health.database_type = 'repository';
      }
    } else {
      // It's a SQLite database connection
      const testQuery = dbOrRepository.prepare('SELECT 1 as test').get();
      health.database = testQuery && testQuery.test === 1 ? 'connected' : 'error';
      health.database_type = 'sqlite';
    }
  } catch (error) {
    health.database = 'error';
    health.database_error = error.message;
  }

  // Determine overall health status
  if (health.database !== 'connected') {
    health.status = 'degraded';
  }

  return health;
}

module.exports = {
  ApiError,
  ApiErrors,
  errorHandler,
  asyncHandler,
  notFoundHandler,
  timeoutHandler,
  rateLimitHandler,
  handleDatabaseError,
  globalErrorCatcher,
  checkApiHealth
};