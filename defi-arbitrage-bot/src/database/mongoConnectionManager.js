const mongoose = require('mongoose');
const chalk = require('chalk');

class MongoConnectionManager {
  constructor(connectionString, options = {}) {
    this.connectionString = connectionString;
    this.connection = null;
    this.isConnected = false;
    
    // Default connection options
    this.options = {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      retryWrites: true,
      w: 'majority',
      ...options
    };
    
    this.stats = {
      connectionAttempts: 0,
      lastConnectionTime: null,
      totalQueries: 0,
      failedQueries: 0,
      lastError: null
    };
  }

  async initialize() {
    try {
      this.stats.connectionAttempts++;
      
      console.log(chalk.yellow('🔌 Connecting to MongoDB...'));
      
      // Connect to MongoDB
      await mongoose.connect(this.connectionString, this.options);
      
      this.connection = mongoose.connection;
      this.isConnected = true;
      this.stats.lastConnectionTime = new Date();
      
      // Set up event listeners
      this.setupEventListeners();
      
      console.log(chalk.green('✅ MongoDB connected successfully'));
      console.log(chalk.gray(`   Database: ${this.connection.db.databaseName}`));
      console.log(chalk.gray(`   Host: ${this.connection.host}:${this.connection.port}`));
      
      return true;
    } catch (error) {
      this.stats.lastError = error.message;
      console.error(chalk.red('❌ MongoDB connection failed:'), error.message);
      throw error;
    }
  }

  setupEventListeners() {
    if (!this.connection) return;

    this.connection.on('error', (error) => {
      this.stats.lastError = error.message;
      this.stats.failedQueries++;
      console.error(chalk.red('🚨 MongoDB connection error:'), error.message);
    });

    this.connection.on('disconnected', () => {
      this.isConnected = false;
      console.warn(chalk.yellow('⚠️  MongoDB disconnected'));
    });

    this.connection.on('reconnected', () => {
      this.isConnected = true;
      console.log(chalk.green('🔄 MongoDB reconnected'));
    });

    // Monitor slow operations
    this.connection.on('slow', (info) => {
      console.warn(chalk.yellow(`🐌 Slow MongoDB operation: ${info.ms}ms`));
    });
  }

  getConnection() {
    if (!this.isConnected || !this.connection) {
      throw new Error('MongoDB not connected. Call initialize() first.');
    }
    return this.connection;
  }

  getStats() {
    if (!this.connection) {
      return {
        status: 'disconnected',
        ...this.stats
      };
    }

    return {
      status: this.isConnected ? 'connected' : 'disconnected',
      database_name: this.connection.db?.databaseName || 'unknown',
      host: this.connection.host || 'unknown',
      port: this.connection.port || 'unknown',
      ready_state: this.connection.readyState,
      ready_state_text: this.getReadyStateText(this.connection.readyState),
      ...this.stats
    };
  }

  getReadyStateText(state) {
    const states = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting'
    };
    return states[state] || 'unknown';
  }

  async healthCheck() {
    try {
      if (!this.isConnected || !this.connection) {
        return {
          status: 'error',
          message: 'Not connected to MongoDB',
          timestamp: new Date().toISOString()
        };
      }

      // Perform a simple ping operation
      const startTime = Date.now();
      await this.connection.db.admin().ping();
      const responseTime = Date.now() - startTime;

      return {
        status: 'ok',
        response_time_ms: responseTime,
        database: this.connection.db.databaseName,
        timestamp: new Date().toISOString(),
        connection_stats: this.getStats()
      };
    } catch (error) {
      this.stats.lastError = error.message;
      return {
        status: 'error',
        message: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  async testConnection() {
    try {
      console.log(chalk.blue('🧪 Testing MongoDB connection...'));
      
      const health = await this.healthCheck();
      
      if (health.status === 'ok') {
        console.log(chalk.green(`✅ Connection test passed (${health.response_time_ms}ms)`));
        return true;
      } else {
        console.error(chalk.red('❌ Connection test failed:'), health.message);
        return false;
      }
    } catch (error) {
      console.error(chalk.red('❌ Connection test error:'), error.message);
      return false;
    }
  }

  async close() {
    try {
      if (this.connection && this.isConnected) {
        console.log(chalk.yellow('🔌 Closing MongoDB connection...'));
        
        await mongoose.connection.close();
        
        this.isConnected = false;
        this.connection = null;
        
        console.log(chalk.green('✅ MongoDB connection closed'));
      }
    } catch (error) {
      console.error(chalk.red('❌ Error closing MongoDB connection:'), error.message);
      throw error;
    }
  }

  // Utility method to create indexes
  async createIndexes(collection, indexes) {
    try {
      if (!this.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const db = this.connection.db;
      const col = db.collection(collection);
      
      for (const index of indexes) {
        await col.createIndex(index.fields, index.options || {});
        console.log(chalk.gray(`   Created index on ${collection}: ${JSON.stringify(index.fields)}`));
      }
      
      return true;
    } catch (error) {
      console.error(chalk.red(`❌ Error creating indexes for ${collection}:`), error.message);
      throw error;
    }
  }

  // Get database statistics
  async getDatabaseStats() {
    try {
      if (!this.isConnected) {
        return null;
      }

      const db = this.connection.db;
      const stats = await db.stats();
      
      return {
        database_name: stats.db,
        collections: stats.collections,
        data_size_mb: (stats.dataSize / 1024 / 1024).toFixed(2),
        storage_size_mb: (stats.storageSize / 1024 / 1024).toFixed(2),
        index_size_mb: (stats.indexSize / 1024 / 1024).toFixed(2),
        documents: stats.objects,
        avg_obj_size: stats.avgObjSize
      };
    } catch (error) {
      console.error(chalk.red('❌ Error getting database stats:'), error.message);
      return null;
    }
  }

  // Monitor connection status
  startMonitoring(intervalMs = 60000) {
    setInterval(async () => {
      try {
        const health = await this.healthCheck();
        if (health.status !== 'ok') {
          console.warn(chalk.yellow('⚠️  MongoDB health check failed:'), health.message);
        }
      } catch (error) {
        console.error(chalk.red('❌ MongoDB monitoring error:'), error.message);
      }
    }, intervalMs);
  }
}

module.exports = MongoConnectionManager;