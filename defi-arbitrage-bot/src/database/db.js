const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const chalk = require('chalk');

class DatabaseManager {
  constructor(dbPath = './data/arbitrage.db') {
    // Ensure data directory exists
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(chalk.blue(`📁 Created data directory: ${dir}`));
    }

    this.dbPath = dbPath;
    this.db = null;
    this.isConnected = false;
    
    this.connect();
  }

  connect() {
    try {
      // Initialize database connection
      this.db = new Database(this.dbPath);
      
      // Set pragmas for performance and reliability
      this.db.pragma('journal_mode = WAL');  // Write-Ahead Logging for concurrent reads
      this.db.pragma('synchronous = NORMAL'); // Balance between speed and safety
      this.db.pragma('foreign_keys = ON');    // Enable foreign key constraints
      this.db.pragma('temp_store = memory');   // Store temp tables in memory
      
      this.isConnected = true;
      console.log(chalk.green(`📊 Database connected: ${this.dbPath}`));
      
      // Test connection
      const result = this.db.prepare('SELECT 1 as test').get();
      if (result.test !== 1) {
        throw new Error('Database connection test failed');
      }
      
    } catch (error) {
      console.error(chalk.red('❌ Database connection failed:'), error.message);
      throw error;
    }
  }

  initialize() {
    if (!this.isConnected) {
      throw new Error('Database not connected');
    }

    try {
      // Create opportunities table with all required fields
      const schema = `
        CREATE TABLE IF NOT EXISTS opportunities (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          
          -- Opportunity details
          type TEXT NOT NULL CHECK(type IN ('DEX_TO_DEX', 'TRIANGULAR')),
          pair_name TEXT,  -- e.g., 'WETH-USDT'
          
          -- DEX-to-DEX specific
          buy_dex TEXT,
          sell_dex TEXT,
          buy_price REAL,
          sell_price REAL,
          
          -- Triangular specific
          path TEXT,  -- JSON array: ["WETH", "USDT", "DAI"]
          start_token TEXT,
          
          -- Financial metrics
          trade_amount_usd REAL NOT NULL,
          gross_profit_usd REAL NOT NULL,
          swap_fees_usd REAL NOT NULL,
          gas_cost_usd REAL NOT NULL,
          slippage_usd REAL NOT NULL,
          net_profit_usd REAL NOT NULL,
          net_profit_percent REAL NOT NULL,
          
          -- Status and flags
          is_profitable INTEGER NOT NULL CHECK(is_profitable IN (0, 1)),
          was_simulated INTEGER DEFAULT 0 CHECK(was_simulated IN (0, 1)),
          
          -- Market data
          gas_price_gwei REAL,
          eth_price_usd REAL,
          block_number INTEGER,
          
          -- Additional data
          simulation_result TEXT,  -- JSON string with full simulation details
          metadata TEXT,           -- JSON for any extra data
          
          -- Audit fields
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          scan_id TEXT  -- For grouping opportunities from the same scan
        );
      `;

      this.db.exec(schema);

      // Create performance indexes
      const indexes = `
        CREATE INDEX IF NOT EXISTS idx_timestamp ON opportunities(timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_profitable ON opportunities(is_profitable, net_profit_usd DESC);
        CREATE INDEX IF NOT EXISTS idx_type ON opportunities(type);
        CREATE INDEX IF NOT EXISTS idx_timestamp_profitable ON opportunities(timestamp DESC, is_profitable);
        CREATE INDEX IF NOT EXISTS idx_pair_name ON opportunities(pair_name);
        CREATE INDEX IF NOT EXISTS idx_scan_id ON opportunities(scan_id);
        CREATE INDEX IF NOT EXISTS idx_net_profit ON opportunities(net_profit_usd DESC);
        CREATE INDEX IF NOT EXISTS idx_created_at ON opportunities(created_at DESC);
      `;

      this.db.exec(indexes);

      console.log(chalk.green('✅ Database schema initialized with indexes'));
      
      // Log database info
      const tableInfo = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
      console.log(chalk.gray(`📋 Tables created: ${tableInfo.map(t => t.name).join(', ')}`));
      
      const indexInfo = this.db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'").all();
      console.log(chalk.gray(`🔍 Indexes created: ${indexInfo.length} performance indexes`));
      
    } catch (error) {
      console.error(chalk.red('❌ Database schema initialization failed:'), error.message);
      throw error;
    }
  }

  getConnection() {
    if (!this.isConnected) {
      throw new Error('Database not connected');
    }
    return this.db;
  }

  isHealthy() {
    try {
      if (!this.isConnected || !this.db) return false;
      
      // Test with a simple query
      const result = this.db.prepare('SELECT COUNT(*) as count FROM opportunities').get();
      return typeof result.count === 'number';
    } catch (error) {
      console.error(chalk.yellow('⚠️ Database health check failed:'), error.message);
      return false;
    }
  }

  getStats() {
    try {
      const fileStats = fs.statSync(this.dbPath);
      const fileSizeMB = (fileStats.size / 1024 / 1024).toFixed(2);
      
      const dbStats = this.db.prepare(`
        SELECT 
          COUNT(*) as total_records,
          MAX(timestamp) as last_record
        FROM opportunities
      `).get();

      return {
        file_size_mb: fileSizeMB,
        total_records: dbStats.total_records,
        last_record: dbStats.last_record,
        is_healthy: this.isHealthy()
      };
    } catch (error) {
      console.error(chalk.yellow('⚠️ Could not get database stats:'), error.message);
      return null;
    }
  }

  backup(backupPath = null) {
    try {
      if (!backupPath) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        backupPath = `./data/backup_${timestamp}.db`;
      }
      
      // Create backup directory if needed
      const backupDir = path.dirname(backupPath);
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }
      
      // SQLite backup
      this.db.backup(backupPath);
      
      console.log(chalk.blue(`💾 Database backed up to: ${backupPath}`));
      return backupPath;
    } catch (error) {
      console.error(chalk.red('❌ Database backup failed:'), error.message);
      throw error;
    }
  }

  vacuum() {
    try {
      console.log(chalk.yellow('🧹 Running database vacuum...'));
      this.db.exec('VACUUM');
      console.log(chalk.green('✅ Database vacuum completed'));
    } catch (error) {
      console.error(chalk.red('❌ Database vacuum failed:'), error.message);
    }
  }

  close() {
    try {
      if (this.db && this.isConnected) {
        // Run a final vacuum to optimize storage
        this.vacuum();
        
        this.db.close();
        this.isConnected = false;
        console.log(chalk.green('📊 Database connection closed gracefully'));
      }
    } catch (error) {
      console.error(chalk.red('❌ Error closing database:'), error.message);
    }
  }

  // For testing and development only
  reset() {
    if (!this.isConnected) {
      throw new Error('Database not connected');
    }
    
    console.log(chalk.yellow('⚠️ Resetting database (all data will be lost)'));
    this.db.exec('DROP TABLE IF EXISTS opportunities');
    this.initialize();
    console.log(chalk.green('✅ Database reset completed'));
  }

  // Execute raw SQL (for migrations or advanced operations)
  exec(sql) {
    if (!this.isConnected) {
      throw new Error('Database not connected');
    }
    return this.db.exec(sql);
  }

  // Prepare statement (for repository classes)
  prepare(sql) {
    if (!this.isConnected) {
      throw new Error('Database not connected');
    }
    return this.db.prepare(sql);
  }
}

module.exports = DatabaseManager;