const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const chalk = require('chalk');

// Import routes
const createOpportunityRoutes = require('./routes/opportunities');
const createStatsRoutes = require('./routes/stats');

// Import middleware
const { 
  errorHandler, 
  notFoundHandler, 
  globalErrorCatcher,
  checkApiHealth,
  timeoutHandler
} = require('./middleware/errorHandler');
const { validateHealthCheck } = require('./middleware/validator');

/**
 * Create Express Application
 */
function createServer(dbOrRepository) {
  const app = express();

  // Trust proxy for correct IP addresses behind load balancers
  app.set('trust proxy', 1);

  // Security middleware
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
      },
    },
    crossOriginEmbedderPolicy: false
  }));

  // CORS configuration
  const corsOptions = {
    origin: function (origin, callback) {
      // Allow requests with no origin (mobile apps, etc.)
      if (!origin) return callback(null, true);
      
      const allowedOrigins = process.env.API_CORS_ORIGIN?.split(',') || ['*'];
      
      if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true,
    maxAge: 86400 // 24 hours
  };
  
  app.use(cors(corsOptions));

  // Request timeout middleware
  app.use(timeoutHandler(30000)); // 30 second timeout

  // Body parsing middleware
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Request logging middleware
  app.use((req, res, next) => {
    const timestamp = new Date().toISOString();
    const userAgent = req.get('User-Agent')?.substring(0, 100) || 'Unknown';
    const ip = req.ip || req.connection.remoteAddress || 'Unknown';
    
    // Log request details (but filter sensitive info)
    const logData = {
      timestamp,
      method: req.method,
      url: req.originalUrl,
      ip: ip.replace(/^::ffff:/, ''), // Clean IPv4-mapped IPv6 addresses
      userAgent,
      contentLength: req.get('Content-Length') || 0
    };

    // Color-coded logging
    const methodColor = {
      GET: chalk.green,
      POST: chalk.blue,
      PUT: chalk.yellow,
      DELETE: chalk.red,
      OPTIONS: chalk.gray
    }[req.method] || chalk.white;

    console.log(methodColor(`📡 ${req.method} ${req.originalUrl}`), chalk.gray(`from ${logData.ip}`));
    
    // Log response time
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      const statusColor = res.statusCode >= 400 ? chalk.red : chalk.green;
      console.log(statusColor(`   ${res.statusCode} - ${duration}ms`));
    });

    next();
  });

  // API rate limiting info header
  app.use((req, res, next) => {
    res.set('X-RateLimit-Limit', '1000');
    res.set('X-RateLimit-Remaining', '999');
    res.set('X-RateLimit-Reset', new Date(Date.now() + 3600000).toISOString());
    next();
  });

  // Health check endpoint (must be before other routes)
  app.get('/health', validateHealthCheck, (req, res) => {
    try {
      const health = checkApiHealth(dbOrRepository);
      
      // Set cache headers for health checks
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
      
      const statusCode = health.status === 'ok' ? 200 : 503;
      res.status(statusCode).json(health);
    } catch (error) {
      console.error(chalk.red('❌ Health check failed:'), error.message);
      res.status(503).json({
        status: 'error',
        timestamp: new Date().toISOString(),
        error: 'Health check failed'
      });
    }
  });

  // API info endpoint
  app.get('/api', (req, res) => {
    const apiInfo = {
      name: 'DeFi Arbitrage Bot API',
      version: '1.0.0',
      description: 'REST API for querying arbitrage opportunities and statistics',
      endpoints: {
        health: '/health',
        opportunities: {
          list: 'GET /api/opportunities',
          getById: 'GET /api/opportunities/:id',
          latest: 'GET /api/opportunities/latest',
          top: 'GET /api/opportunities/top',
          profitable: 'GET /api/opportunities/profitable',
          byPair: 'GET /api/opportunities/by-pair/:pairName',
          byScan: 'GET /api/opportunities/by-scan/:scanId',
          count: 'GET /api/opportunities/count',
          search: 'GET /api/opportunities/search'
        },
        statistics: {
          overview: 'GET /api/stats',
          summary: 'GET /api/stats/summary',
          byDate: 'GET /api/stats/by-date',
          byType: 'GET /api/stats/by-type',
          pairs: 'GET /api/stats/pairs',
          performance: 'GET /api/stats/performance',
          trends: 'GET /api/stats/trends'
        }
      },
      documentation: 'See README.md for detailed API documentation',
      timestamp: new Date().toISOString()
    };

    res.json(apiInfo);
  });

  // Mount API routes
  if (dbOrRepository) {
    app.use('/api/opportunities', createOpportunityRoutes(dbOrRepository));
    app.use('/api/stats', createStatsRoutes(dbOrRepository));
  } else {
    // Database not available - return service unavailable for API routes
    app.use('/api/*', (req, res) => {
      res.status(503).json({
        success: false,
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database connection not available',
          status: 503
        },
        timestamp: new Date().toISOString()
      });
    });
  }

  // Favicon handler (prevent 404 spam in logs)
  app.get('/favicon.ico', (req, res) => {
    res.status(204).end();
  });

  // 404 handler for all other routes
  app.use(notFoundHandler);

  // Global error handler (must be last)
  app.use(errorHandler);

  return app;
}

/**
 * Start API Server
 */
function startServer(dbOrRepository, port = 3000, host = 'localhost') {
  // Initialize global error handlers
  globalErrorCatcher();

  const app = createServer(dbOrRepository);

  const server = app.listen(port, host, () => {
    console.log(chalk.green.bold('\n📡 API Server Started'));
    console.log(chalk.green('════════════════════════'));
    console.log(chalk.white(`🌐 URL: http://${host}:${port}`));
    console.log(chalk.white(`📋 Health: http://${host}:${port}/health`));
    console.log(chalk.white(`📊 Stats: http://${host}:${port}/api/stats`));
    console.log(chalk.white(`🔍 Opportunities: http://${host}:${port}/api/opportunities`));
    console.log(chalk.white(`📚 API Info: http://${host}:${port}/api`));
    console.log(chalk.gray(`⏰ Started at: ${new Date().toISOString()}`));
    console.log(chalk.green('════════════════════════\n'));
  });

  // Handle server errors
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(chalk.red(`❌ Port ${port} is already in use`));
      console.error(chalk.yellow(`💡 Try: lsof -ti:${port} | xargs kill -9`));
    } else if (error.code === 'EACCES') {
      console.error(chalk.red(`❌ Permission denied for port ${port}`));
      console.error(chalk.yellow(`💡 Try using a port >= 1024 or run with sudo`));
    } else {
      console.error(chalk.red('❌ Server error:'), error);
    }
    process.exit(1);
  });

  // Graceful shutdown handlers
  const shutdown = (signal) => {
    console.log(chalk.yellow(`\n🛑 Received ${signal}. Shutting down API server gracefully...`));
    
    server.close((err) => {
      if (err) {
        console.error(chalk.red('❌ Error during server shutdown:'), err);
        process.exit(1);
      } else {
        console.log(chalk.green('✅ API server closed successfully'));
        process.exit(0);
      }
    });

    // Force shutdown after 10 seconds
    setTimeout(() => {
      console.error(chalk.red('❌ Force shutdown - server did not close in time'));
      process.exit(1);
    }, 10000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Handle uncaught exceptions gracefully
  process.on('uncaughtException', (error) => {
    console.error(chalk.red('🚨 Uncaught Exception in API server:'), error);
    shutdown('UNCAUGHT_EXCEPTION');
  });

  process.on('unhandledRejection', (reason, promise) => {
    console.error(chalk.red('🚨 Unhandled Promise Rejection in API server:'), reason);
    console.error('Promise:', promise);
  });

  return server;
}

/**
 * Test Server Connection
 */
function testServer(port = 3000, host = 'localhost') {
  const http = require('http');
  
  return new Promise((resolve, reject) => {
    const request = http.get(`http://${host}:${port}/health`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const health = JSON.parse(data);
          resolve({ status: res.statusCode, health });
        } catch (error) {
          reject(new Error('Invalid health response format'));
        }
      });
    });

    request.on('error', (error) => {
      reject(error);
    });

    request.setTimeout(5000, () => {
      request.destroy();
      reject(new Error('Health check timeout'));
    });
  });
}

/**
 * Get Server Info
 */
function getServerInfo(server) {
  if (!server || !server.listening) {
    return { status: 'stopped', address: null, port: null };
  }

  const address = server.address();
  return {
    status: 'running',
    address: address.address,
    port: address.port,
    family: address.family
  };
}

module.exports = {
  createServer,
  startServer,
  testServer,
  getServerInfo
};