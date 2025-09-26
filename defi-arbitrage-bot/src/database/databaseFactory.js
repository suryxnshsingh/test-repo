const chalk = require('chalk');

// SQLite imports
const DatabaseManager = require('./db');
const OpportunityRepository = require('./opportunityRepository');

// MongoDB imports
const MongoConnectionManager = require('./mongoConnectionManager');
const MongoOpportunityRepository = require('./mongoOpportunityRepository');

class DatabaseFactory {
  static async create(config = {}) {
    const dbType = config.type || process.env.DB_TYPE || 'sqlite';
    
    console.log(chalk.blue(`🗄️  Initializing ${dbType.toUpperCase()} database...`));
    
    try {
      switch (dbType.toLowerCase()) {
        case 'mongodb':
        case 'mongo':
          return await this.createMongoDB(config);
          
        case 'sqlite':
        default:
          return await this.createSQLite(config);
      }
    } catch (error) {
      console.error(chalk.red(`❌ Failed to create ${dbType} database:`, error.message));
      throw error;
    }
  }

  static async createSQLite(config = {}) {
    const dbPath = config.path || process.env.DB_PATH || './data/arbitrage.db';
    
    console.log(chalk.yellow('📁 Setting up SQLite database...'));
    
    const dbManager = new DatabaseManager(dbPath);
    await dbManager.initialize();
    
    const repository = new OpportunityRepository(dbManager.getConnection());
    
    // Show database stats
    const dbStats = dbManager.getStats();
    if (dbStats) {
      console.log(chalk.gray(`   Database: ${dbStats.total_records} records, ${dbStats.file_size_mb} MB`));
    }
    
    return {
      type: 'sqlite',
      manager: dbManager,
      repository: repository,
      connection: dbManager.getConnection(),
      async close() {
        return dbManager.close();
      },
      async healthCheck() {
        try {
          const stats = dbManager.getStats();
          return {
            status: 'ok',
            type: 'sqlite',
            database_path: dbPath,
            total_records: stats?.total_records || 0,
            file_size_mb: stats?.file_size_mb || 0,
            timestamp: new Date().toISOString()
          };
        } catch (error) {
          return {
            status: 'error',
            type: 'sqlite',
            message: error.message,
            timestamp: new Date().toISOString()
          };
        }
      },
      getStats() {
        return dbManager.getStats();
      }
    };
  }

  static async createMongoDB(config = {}) {
    const mongoUri = config.uri || process.env.MONGODB_URI;
    
    if (!mongoUri) {
      throw new Error('MongoDB URI not provided. Set MONGODB_URI environment variable or pass uri in config.');
    }
    
    console.log(chalk.yellow('🍃 Setting up MongoDB database...'));
    
    const connectionOptions = {
      maxPoolSize: parseInt(config.maxPoolSize || process.env.MONGODB_MAX_POOL_SIZE) || 10,
      serverSelectionTimeoutMS: parseInt(config.timeoutMs || process.env.MONGODB_TIMEOUT_MS) || 5000,
      socketTimeoutMS: 45000,
      retryWrites: true,
      w: 'majority'
    };
    
    const mongoManager = new MongoConnectionManager(mongoUri, connectionOptions);
    await mongoManager.initialize();
    
    const repository = new MongoOpportunityRepository(mongoManager);
    
    // Create indexes for optimal performance
    await repository.createIndexes();
    
    // Show database stats
    const dbStats = await mongoManager.getDatabaseStats();
    if (dbStats) {
      console.log(chalk.gray(`   Database: ${dbStats.documents} records, ${dbStats.data_size_mb} MB`));
    }
    
    return {
      type: 'mongodb',
      manager: mongoManager,
      repository: repository,
      connection: mongoManager.getConnection(),
      async close() {
        return mongoManager.close();
      },
      async healthCheck() {
        return mongoManager.healthCheck();
      },
      getStats() {
        return mongoManager.getStats();
      }
    };
  }

  static async testConnection(config = {}) {
    const dbType = config.type || process.env.DB_TYPE || 'sqlite';
    
    console.log(chalk.blue(`🧪 Testing ${dbType.toUpperCase()} connection...`));
    
    try {
      const database = await this.create(config);
      const health = await database.healthCheck();
      
      if (health.status === 'ok') {
        console.log(chalk.green(`✅ ${dbType.toUpperCase()} connection test passed`));
        await database.close();
        return true;
      } else {
        console.error(chalk.red(`❌ ${dbType.toUpperCase()} connection test failed:`, health.message));
        await database.close();
        return false;
      }
    } catch (error) {
      console.error(chalk.red(`❌ ${dbType.toUpperCase()} connection test error:`, error.message));
      return false;
    }
  }

  static async migrate(fromConfig, toConfig) {
    console.log(chalk.blue('🔄 Starting database migration...'));
    
    try {
      // Create source database
      const sourceDb = await this.create(fromConfig);
      console.log(chalk.yellow(`📖 Connected to source ${sourceDb.type} database`));
      
      // Create destination database
      const destDb = await this.create(toConfig);
      console.log(chalk.yellow(`📝 Connected to destination ${destDb.type} database`));
      
      // Get all opportunities from source
      console.log(chalk.blue('📊 Fetching all opportunities from source...'));
      const opportunities = await sourceDb.repository.findAll({ limit: 100000, offset: 0 });
      
      console.log(chalk.blue(`🔄 Migrating ${opportunities.length} opportunities...`));
      
      let migrated = 0;
      let failed = 0;
      
      for (const opportunity of opportunities) {
        try {
          // Remove the ID for insertion into new database
          const { id, ...opportunityData } = opportunity;
          
          await destDb.repository.create(opportunityData);
          migrated++;
          
          if (migrated % 100 === 0) {
            console.log(chalk.gray(`   Migrated ${migrated}/${opportunities.length} records...`));
          }
        } catch (error) {
          failed++;
          console.error(chalk.red(`❌ Failed to migrate record ${opportunity.id}:`, error.message));
        }
      }
      
      console.log(chalk.green(`✅ Migration completed!`));
      console.log(chalk.white(`   ✅ Migrated: ${migrated} records`));
      if (failed > 0) {
        console.log(chalk.yellow(`   ⚠️  Failed: ${failed} records`));
      }
      
      // Close connections
      await sourceDb.close();
      await destDb.close();
      
      return { migrated, failed };
    } catch (error) {
      console.error(chalk.red('❌ Migration failed:'), error.message);
      throw error;
    }
  }
}

module.exports = DatabaseFactory;