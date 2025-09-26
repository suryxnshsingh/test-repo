const { ApiError, ApiErrors } = require('./errorHandler');
const { validateAndSanitizeQueryParams } = require('../utils/responseFormatter');

/**
 * Pagination Validation Middleware
 */
function validatePagination(req, res, next) {
  try {
    const { limit, offset, order_by, order_dir } = req.query;

    // Validate and sanitize limit
    if (limit !== undefined) {
      const parsedLimit = parseInt(limit);
      if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
        throw ApiErrors.INVALID_PAGINATION('Limit must be between 1 and 100');
      }
      req.query.limit = parsedLimit;
    } else {
      req.query.limit = 50;
    }

    // Validate and sanitize offset
    if (offset !== undefined) {
      const parsedOffset = parseInt(offset);
      if (isNaN(parsedOffset) || parsedOffset < 0) {
        throw ApiErrors.INVALID_PAGINATION('Offset must be >= 0');
      }
      req.query.offset = parsedOffset;
    } else {
      req.query.offset = 0;
    }

    // Validate order_by
    const validOrderBy = ['timestamp', 'net_profit_usd', 'type', 'created_at', 'gross_profit_usd'];
    if (order_by && !validOrderBy.includes(order_by)) {
      throw ApiErrors.INVALID_PARAMETER('order_by', `Must be one of: ${validOrderBy.join(', ')}`);
    }

    // Validate order_dir
    if (order_dir && !['ASC', 'DESC'].includes(order_dir.toUpperCase())) {
      throw ApiErrors.INVALID_PARAMETER('order_dir', 'Must be ASC or DESC');
    }

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * ID Parameter Validation Middleware
 */
function validateId(paramName = 'id') {
  return (req, res, next) => {
    try {
      const id = parseInt(req.params[paramName]);
      
      if (isNaN(id) || id < 1) {
        throw ApiErrors.INVALID_PARAMETER(paramName, 'Must be a positive integer');
      }

      req.params[paramName] = id;
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Date Range Validation Middleware
 */
function validateDateRange(req, res, next) {
  try {
    const { start_date, end_date } = req.query;

    if (!start_date || !end_date) {
      throw ApiErrors.MISSING_PARAMETER('start_date and end_date are required');
    }

    const start = new Date(start_date);
    const end = new Date(end_date);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw ApiErrors.INVALID_DATE_FORMAT();
    }

    if (start > end) {
      throw ApiErrors.INVALID_DATE_RANGE();
    }

    // Validate date range isn't too large (prevent performance issues)
    const daysDiff = (end - start) / (1000 * 60 * 60 * 24);
    if (daysDiff > 365) {
      throw ApiErrors.INVALID_DATE_RANGE('Date range cannot exceed 365 days');
    }

    // Store normalized dates
    req.query.start_date = start.toISOString();
    req.query.end_date = end.toISOString();

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Optional Date Range Validation (allows missing dates)
 */
function validateOptionalDateRange(req, res, next) {
  try {
    const { start_date, end_date } = req.query;

    // If both are missing, that's OK
    if (!start_date && !end_date) {
      return next();
    }

    // If only one is provided, require both
    if ((start_date && !end_date) || (!start_date && end_date)) {
      throw ApiErrors.VALIDATION_ERROR('Both start_date and end_date must be provided together');
    }

    // Validate both dates
    const start = new Date(start_date);
    const end = new Date(end_date);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw ApiErrors.INVALID_DATE_FORMAT();
    }

    if (start > end) {
      throw ApiErrors.INVALID_DATE_RANGE();
    }

    // Validate reasonable date range
    const daysDiff = (end - start) / (1000 * 60 * 60 * 24);
    if (daysDiff > 365) {
      throw ApiErrors.INVALID_DATE_RANGE('Date range cannot exceed 365 days');
    }

    req.query.start_date = start.toISOString();
    req.query.end_date = end.toISOString();

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Opportunity Type Validation Middleware
 */
function validateOpportunityType(req, res, next) {
  try {
    const { type } = req.query;
    
    if (type) {
      const validTypes = ['DEX_TO_DEX', 'TRIANGULAR'];
      if (!validTypes.includes(type)) {
        throw ApiErrors.INVALID_PARAMETER('type', `Must be one of: ${validTypes.join(', ')}`);
      }
    }

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Boolean Parameter Validation
 */
function validateBooleanParam(paramName) {
  return (req, res, next) => {
    try {
      const value = req.query[paramName];
      
      if (value !== undefined) {
        if (!['true', 'false', '1', '0'].includes(value.toString().toLowerCase())) {
          throw ApiErrors.INVALID_PARAMETER(paramName, 'Must be true, false, 1, or 0');
        }
        
        req.query[paramName] = ['true', '1'].includes(value.toString().toLowerCase());
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Numeric Parameter Validation
 */
function validateNumericParam(paramName, min = null, max = null, allowFloat = true) {
  return (req, res, next) => {
    try {
      const value = req.query[paramName];
      
      if (value !== undefined) {
        const parsedValue = allowFloat ? parseFloat(value) : parseInt(value);
        
        if (isNaN(parsedValue)) {
          throw ApiErrors.INVALID_PARAMETER(paramName, `Must be a valid ${allowFloat ? 'number' : 'integer'}`);
        }
        
        if (min !== null && parsedValue < min) {
          throw ApiErrors.INVALID_PARAMETER(paramName, `Must be >= ${min}`);
        }
        
        if (max !== null && parsedValue > max) {
          throw ApiErrors.INVALID_PARAMETER(paramName, `Must be <= ${max}`);
        }
        
        req.query[paramName] = parsedValue;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * String Parameter Validation
 */
function validateStringParam(paramName, minLength = 1, maxLength = 255, allowEmpty = false) {
  return (req, res, next) => {
    try {
      const value = req.query[paramName];
      
      if (value !== undefined) {
        if (typeof value !== 'string') {
          throw ApiErrors.INVALID_PARAMETER(paramName, 'Must be a string');
        }
        
        const trimmedValue = value.trim();
        
        if (!allowEmpty && trimmedValue.length === 0) {
          throw ApiErrors.INVALID_PARAMETER(paramName, 'Cannot be empty');
        }
        
        if (trimmedValue.length < minLength) {
          throw ApiErrors.INVALID_PARAMETER(paramName, `Must be at least ${minLength} characters`);
        }
        
        if (trimmedValue.length > maxLength) {
          throw ApiErrors.INVALID_PARAMETER(paramName, `Must be no more than ${maxLength} characters`);
        }
        
        req.query[paramName] = trimmedValue;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Query Parameter Sanitizer (comprehensive validation)
 */
function sanitizeQueryParams(req, res, next) {
  try {
    // Use the utility function to sanitize all parameters
    const sanitized = validateAndSanitizeQueryParams(req.query);
    req.query = { ...req.query, ...sanitized };
    
    next();
  } catch (error) {
    next(ApiErrors.VALIDATION_ERROR('Invalid query parameters', error.message));
  }
}

/**
 * Timeframe Validation (for stats endpoints)
 */
function validateTimeframe(req, res, next) {
  try {
    const { timeframe } = req.query;
    
    if (timeframe) {
      const validTimeframes = ['day', 'week', 'month', 'all'];
      if (!validTimeframes.includes(timeframe)) {
        throw ApiErrors.INVALID_PARAMETER('timeframe', `Must be one of: ${validTimeframes.join(', ')}`);
      }
    } else {
      req.query.timeframe = 'all';
    }

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Content-Type Validation
 */
function validateContentType(expectedType = 'application/json') {
  return (req, res, next) => {
    try {
      if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
        const contentType = req.get('Content-Type');
        
        if (!contentType || !contentType.includes(expectedType)) {
          throw new ApiError(415, `Content-Type must be ${expectedType}`, 'UNSUPPORTED_MEDIA_TYPE');
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Request Size Validation
 */
function validateRequestSize(maxSizeBytes = 1024 * 1024) { // 1MB default
  return (req, res, next) => {
    try {
      const contentLength = parseInt(req.get('Content-Length')) || 0;
      
      if (contentLength > maxSizeBytes) {
        throw new ApiError(413, `Request too large. Maximum size: ${maxSizeBytes} bytes`, 'REQUEST_TOO_LARGE');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Combined Opportunity Query Validator
 */
function validateOpportunityQuery(req, res, next) {
  // Apply multiple validations in sequence
  const validators = [
    validatePagination,
    validateOptionalDateRange,
    validateOpportunityType,
    validateBooleanParam('profitable'),
    validateStringParam('pair_name', 1, 50, true),
    sanitizeQueryParams
  ];

  let index = 0;
  
  function runNext(error) {
    if (error) return next(error);
    
    if (index >= validators.length) {
      return next();
    }
    
    const validator = validators[index++];
    validator(req, res, runNext);
  }
  
  runNext();
}

/**
 * Health Check Validator
 */
function validateHealthCheck(req, res, next) {
  // Health checks should be simple - no validation needed
  next();
}

module.exports = {
  validatePagination,
  validateId,
  validateDateRange,
  validateOptionalDateRange,
  validateOpportunityType,
  validateBooleanParam,
  validateNumericParam,
  validateStringParam,
  validateTimeframe,
  validateContentType,
  validateRequestSize,
  validateOpportunityQuery,
  validateHealthCheck,
  sanitizeQueryParams
};