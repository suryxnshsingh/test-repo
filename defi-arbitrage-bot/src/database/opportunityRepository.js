const chalk = require('chalk');

class OpportunityRepository {
  constructor(db) {
    this.db = db;
    this.prepareStatements();
  }

  prepareStatements() {
    // Prepared statements for better performance
    this.insertStmt = this.db.prepare(`
      INSERT INTO opportunities (
        type, pair_name, buy_dex, sell_dex, buy_price, sell_price, path, start_token,
        trade_amount_usd, gross_profit_usd, swap_fees_usd, gas_cost_usd, 
        slippage_usd, net_profit_usd, net_profit_percent, is_profitable, 
        was_simulated, gas_price_gwei, eth_price_usd, block_number, 
        simulation_result, metadata, scan_id
      ) VALUES (
        @type, @pair_name, @buy_dex, @sell_dex, @buy_price, @sell_price, @path, @start_token,
        @trade_amount_usd, @gross_profit_usd, @swap_fees_usd, @gas_cost_usd,
        @slippage_usd, @net_profit_usd, @net_profit_percent, @is_profitable,
        @was_simulated, @gas_price_gwei, @eth_price_usd, @block_number,
        @simulation_result, @metadata, @scan_id
      )
    `);

    this.findByIdStmt = this.db.prepare('SELECT * FROM opportunities WHERE id = ?');
    this.countStmt = this.db.prepare('SELECT COUNT(*) as count FROM opportunities');
    this.countProfitableStmt = this.db.prepare('SELECT COUNT(*) as count FROM opportunities WHERE is_profitable = 1');
  }

  /**
   * Create new opportunity record
   * @param {Object} data - Opportunity data
   * @returns {number} Inserted record ID
   */
  create(data) {
    try {
      const params = {
        type: data.type,
        pair_name: data.pair_name || null,
        buy_dex: data.buy_dex || null,
        sell_dex: data.sell_dex || null,
        buy_price: data.buy_price || null,
        sell_price: data.sell_price || null,
        path: data.path ? JSON.stringify(data.path) : null,
        start_token: data.start_token || null,
        trade_amount_usd: data.trade_amount_usd,
        gross_profit_usd: data.gross_profit_usd,
        swap_fees_usd: data.swap_fees_usd,
        gas_cost_usd: data.gas_cost_usd,
        slippage_usd: data.slippage_usd,
        net_profit_usd: data.net_profit_usd,
        net_profit_percent: data.net_profit_percent,
        is_profitable: data.is_profitable ? 1 : 0,
        was_simulated: data.was_simulated ? 1 : 0,
        gas_price_gwei: data.gas_price_gwei || null,
        eth_price_usd: data.eth_price_usd || null,
        block_number: data.block_number || null,
        simulation_result: data.simulation_result ? JSON.stringify(data.simulation_result) : null,
        metadata: data.metadata ? JSON.stringify(data.metadata) : null,
        scan_id: data.scan_id || null
      };

      const info = this.insertStmt.run(params);
      
      if (process.env.DB_LOG_QUERIES === 'true') {
        console.log(chalk.gray(`💾 Created opportunity #${info.lastInsertRowid} (${data.type})`));
      }
      
      return info.lastInsertRowid;
    } catch (error) {
      console.error(chalk.red('❌ Database insert error:'), error.message);
      throw error;
    }
  }

  /**
   * Bulk create multiple opportunities (for performance)
   * @param {Array} dataArray - Array of opportunity data
   * @returns {Array} Array of inserted IDs
   */
  createBulk(dataArray) {
    try {
      const insertMany = this.db.transaction((opportunities) => {
        const results = [];
        for (const data of opportunities) {
          const params = this._prepareParams(data);
          const info = this.insertStmt.run(params);
          results.push(info.lastInsertRowid);
        }
        return results;
      });

      const ids = insertMany(dataArray);
      console.log(chalk.blue(`💾 Bulk created ${ids.length} opportunities`));
      return ids;
    } catch (error) {
      console.error(chalk.red('❌ Bulk insert error:'), error.message);
      throw error;
    }
  }

  /**
   * Find opportunity by ID
   * @param {number} id
   * @returns {Object|null}
   */
  findById(id) {
    try {
      const row = this.findByIdStmt.get(id);
      return this._parseOpportunity(row);
    } catch (error) {
      console.error(chalk.red('❌ Database findById error:'), error.message);
      return null;
    }
  }

  /**
   * Find all opportunities with pagination and filtering
   * @param {Object} options - { limit, offset, orderBy, orderDir, type, profitable, dateFrom, dateTo }
   * @returns {Array}
   */
  findAll(options = {}) {
    try {
      const { 
        limit = 50, 
        offset = 0, 
        orderBy = 'timestamp', 
        orderDir = 'DESC',
        type = null,
        profitable = null,
        dateFrom = null,
        dateTo = null,
        pairName = null
      } = options;

      // Build WHERE clause
      const conditions = [];
      const params = [];

      if (type) {
        conditions.push('type = ?');
        params.push(type);
      }

      if (profitable !== null) {
        conditions.push('is_profitable = ?');
        params.push(profitable ? 1 : 0);
      }

      if (pairName) {
        conditions.push('pair_name = ?');
        params.push(pairName);
      }

      if (dateFrom) {
        conditions.push('timestamp >= ?');
        params.push(dateFrom);
      }

      if (dateTo) {
        conditions.push('timestamp <= ?');
        params.push(dateTo);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      // Validate and build ORDER BY
      const validOrderBy = ['timestamp', 'net_profit_usd', 'type', 'created_at', 'gross_profit_usd'];
      const column = validOrderBy.includes(orderBy) ? orderBy : 'timestamp';
      const direction = orderDir.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

      const sql = `
        SELECT * FROM opportunities 
        ${whereClause}
        ORDER BY ${column} ${direction}
        LIMIT ? OFFSET ?
      `;

      params.push(limit, offset);

      const stmt = this.db.prepare(sql);
      const rows = stmt.all(...params);
      return rows.map(row => this._parseOpportunity(row));
    } catch (error) {
      console.error(chalk.red('❌ Database findAll error:'), error.message);
      return [];
    }
  }

  /**
   * Find profitable opportunities only
   * @param {number} limit
   * @param {number} minProfitUSD - Minimum profit threshold
   * @returns {Array}
   */
  findProfitable(limit = 50, minProfitUSD = 0) {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM opportunities 
        WHERE is_profitable = 1 AND net_profit_usd >= ?
        ORDER BY net_profit_usd DESC 
        LIMIT ?
      `);

      const rows = stmt.all(minProfitUSD, limit);
      return rows.map(row => this._parseOpportunity(row));
    } catch (error) {
      console.error(chalk.red('❌ Database findProfitable error:'), error.message);
      return [];
    }
  }

  /**
   * Find by opportunity type
   * @param {string} type - 'DEX_TO_DEX' or 'TRIANGULAR'
   * @param {number} limit
   * @returns {Array}
   */
  findByType(type, limit = 50) {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM opportunities 
        WHERE type = ? 
        ORDER BY timestamp DESC 
        LIMIT ?
      `);

      const rows = stmt.all(type, limit);
      return rows.map(row => this._parseOpportunity(row));
    } catch (error) {
      console.error(chalk.red('❌ Database findByType error:'), error.message);
      return [];
    }
  }

  /**
   * Find opportunities within date range
   * @param {string} startDate - ISO date string
   * @param {string} endDate - ISO date string
   * @param {number} limit
   * @returns {Array}
   */
  findByDateRange(startDate, endDate, limit = 100) {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM opportunities 
        WHERE timestamp BETWEEN ? AND ? 
        ORDER BY timestamp DESC
        LIMIT ?
      `);

      const rows = stmt.all(startDate, endDate, limit);
      return rows.map(row => this._parseOpportunity(row));
    } catch (error) {
      console.error(chalk.red('❌ Database findByDateRange error:'), error.message);
      return [];
    }
  }

  /**
   * Find by specific pair name
   * @param {string} pairName - e.g., 'WETH-USDT'
   * @param {number} limit
   * @returns {Array}
   */
  findByPair(pairName, limit = 50) {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM opportunities 
        WHERE pair_name = ? 
        ORDER BY timestamp DESC 
        LIMIT ?
      `);

      const rows = stmt.all(pairName, limit);
      return rows.map(row => this._parseOpportunity(row));
    } catch (error) {
      console.error(chalk.red('❌ Database findByPair error:'), error.message);
      return [];
    }
  }

  /**
   * Get latest N opportunities
   * @param {number} limit
   * @returns {Array}
   */
  findLatest(limit = 10) {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM opportunities 
        ORDER BY timestamp DESC 
        LIMIT ?
      `);

      const rows = stmt.all(limit);
      return rows.map(row => this._parseOpportunity(row));
    } catch (error) {
      console.error(chalk.red('❌ Database findLatest error:'), error.message);
      return [];
    }
  }

  /**
   * Get top N opportunities by profit
   * @param {number} limit
   * @param {string} timeframe - 'day', 'week', 'month', 'all'
   * @returns {Array}
   */
  findTopProfitable(limit = 10, timeframe = 'all') {
    try {
      let dateFilter = '';
      const params = [];

      if (timeframe !== 'all') {
        const intervals = {
          day: "datetime('now', '-1 day')",
          week: "datetime('now', '-7 days')",
          month: "datetime('now', '-30 days')"
        };
        
        if (intervals[timeframe]) {
          dateFilter = `AND timestamp >= ${intervals[timeframe]}`;
        }
      }

      const stmt = this.db.prepare(`
        SELECT * FROM opportunities 
        WHERE is_profitable = 1 ${dateFilter}
        ORDER BY net_profit_usd DESC 
        LIMIT ?
      `);

      const rows = stmt.all(limit);
      return rows.map(row => this._parseOpportunity(row));
    } catch (error) {
      console.error(chalk.red('❌ Database findTopProfitable error:'), error.message);
      return [];
    }
  }

  /**
   * Get opportunities from specific scan
   * @param {string} scanId
   * @returns {Array}
   */
  findByScanId(scanId) {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM opportunities 
        WHERE scan_id = ? 
        ORDER BY created_at ASC
      `);

      const rows = stmt.all(scanId);
      return rows.map(row => this._parseOpportunity(row));
    } catch (error) {
      console.error(chalk.red('❌ Database findByScanId error:'), error.message);
      return [];
    }
  }

  /**
   * Get comprehensive statistical summary
   * @param {string} timeframe - 'day', 'week', 'month', 'all'
   * @returns {Object}
   */
  getStats(timeframe = 'all') {
    try {
      let dateFilter = '';
      
      if (timeframe !== 'all') {
        const intervals = {
          day: "AND timestamp >= datetime('now', '-1 day')",
          week: "AND timestamp >= datetime('now', '-7 days')",
          month: "AND timestamp >= datetime('now', '-30 days')"
        };
        
        dateFilter = intervals[timeframe] || '';
      }

      const stats = this.db.prepare(`
        SELECT 
          COUNT(*) as total_opportunities,
          SUM(CASE WHEN is_profitable = 1 THEN 1 ELSE 0 END) as profitable_count,
          SUM(CASE WHEN is_profitable = 0 THEN 1 ELSE 0 END) as unprofitable_count,
          SUM(gross_profit_usd) as total_gross_profit,
          SUM(net_profit_usd) as total_net_profit,
          AVG(net_profit_usd) as avg_net_profit,
          AVG(net_profit_percent) as avg_profit_percent,
          MAX(net_profit_usd) as max_profit,
          MIN(net_profit_usd) as min_profit,
          SUM(swap_fees_usd) as total_swap_fees,
          SUM(gas_cost_usd) as total_gas_costs,
          SUM(CASE WHEN type = 'DEX_TO_DEX' THEN 1 ELSE 0 END) as dex_to_dex_count,
          SUM(CASE WHEN type = 'TRIANGULAR' THEN 1 ELSE 0 END) as triangular_count,
          SUM(CASE WHEN was_simulated = 1 THEN 1 ELSE 0 END) as simulated_count,
          AVG(gas_price_gwei) as avg_gas_price,
          MIN(timestamp) as first_opportunity,
          MAX(timestamp) as last_opportunity
        FROM opportunities 
        WHERE 1=1 ${dateFilter}
      `).get();

      const bestOpp = this.db.prepare(`
        SELECT id, type, pair_name, net_profit_usd, timestamp, buy_dex, sell_dex
        FROM opportunities 
        WHERE is_profitable = 1 ${dateFilter}
        ORDER BY net_profit_usd DESC 
        LIMIT 1
      `).get();

      const worstOpp = this.db.prepare(`
        SELECT id, type, pair_name, net_profit_usd, timestamp, buy_dex, sell_dex
        FROM opportunities 
        WHERE 1=1 ${dateFilter}
        ORDER BY net_profit_usd ASC 
        LIMIT 1
      `).get();

      // Calculate additional metrics
      const profitRate = stats.total_opportunities > 0 
        ? ((stats.profitable_count / stats.total_opportunities) * 100).toFixed(2)
        : '0.00';

      const avgDailyOpportunities = this.db.prepare(`
        SELECT 
          COUNT(DISTINCT DATE(timestamp)) as distinct_days,
          COUNT(*) as total_ops
        FROM opportunities 
        WHERE 1=1 ${dateFilter}
      `).get();

      const dailyAvg = avgDailyOpportunities.distinct_days > 0 
        ? (avgDailyOpportunities.total_ops / avgDailyOpportunities.distinct_days).toFixed(2)
        : '0.00';

      return {
        timeframe,
        ...stats,
        profit_rate: profitRate,
        avg_daily_opportunities: dailyAvg,
        best_opportunity: bestOpp,
        worst_opportunity: worstOpp,
        efficiency_metrics: {
          profitable_ratio: profitRate + '%',
          avg_fees_per_trade: stats.total_opportunities > 0 
            ? (stats.total_swap_fees / stats.total_opportunities).toFixed(4)
            : '0.0000',
          avg_gas_per_trade: stats.total_opportunities > 0 
            ? (stats.total_gas_costs / stats.total_opportunities).toFixed(4)
            : '0.0000'
        }
      };
    } catch (error) {
      console.error(chalk.red('❌ Database getStats error:'), error.message);
      return null;
    }
  }

  /**
   * Get pair performance analysis
   * @param {number} limit
   * @returns {Array}
   */
  getPairAnalysis(limit = 10) {
    try {
      const stmt = this.db.prepare(`
        SELECT 
          pair_name,
          COUNT(*) as total_opportunities,
          SUM(CASE WHEN is_profitable = 1 THEN 1 ELSE 0 END) as profitable_count,
          AVG(net_profit_usd) as avg_profit,
          SUM(net_profit_usd) as total_profit,
          MAX(net_profit_usd) as best_profit,
          MIN(net_profit_usd) as worst_profit,
          AVG(gross_profit_usd) as avg_gross_profit,
          AVG(swap_fees_usd) as avg_fees,
          MAX(timestamp) as last_seen
        FROM opportunities 
        WHERE pair_name IS NOT NULL
        GROUP BY pair_name
        ORDER BY total_opportunities DESC
        LIMIT ?
      `);

      const rows = stmt.all(limit);
      
      return rows.map(row => ({
        ...row,
        profit_rate: row.total_opportunities > 0 
          ? ((row.profitable_count / row.total_opportunities) * 100).toFixed(2) + '%'
          : '0.00%'
      }));
    } catch (error) {
      console.error(chalk.red('❌ Database getPairAnalysis error:'), error.message);
      return [];
    }
  }

  /**
   * Count total opportunities
   * @returns {number}
   */
  count() {
    try {
      return this.countStmt.get().count;
    } catch (error) {
      console.error(chalk.red('❌ Database count error:'), error.message);
      return 0;
    }
  }

  /**
   * Count profitable opportunities
   * @returns {number}
   */
  countProfitable() {
    try {
      return this.countProfitableStmt.get().count;
    } catch (error) {
      console.error(chalk.red('❌ Database countProfitable error:'), error.message);
      return 0;
    }
  }

  /**
   * Update opportunity (rarely needed, but available)
   * @param {number} id
   * @param {Object} updates
   * @returns {boolean}
   */
  update(id, updates) {
    try {
      const setClause = Object.keys(updates).map(key => `${key} = @${key}`).join(', ');
      const sql = `UPDATE opportunities SET ${setClause} WHERE id = @id`;
      
      const stmt = this.db.prepare(sql);
      const info = stmt.run({ ...updates, id });
      
      return info.changes > 0;
    } catch (error) {
      console.error(chalk.red('❌ Database update error:'), error.message);
      return false;
    }
  }

  /**
   * Delete opportunity by ID (for testing/cleanup)
   * @param {number} id
   * @returns {boolean}
   */
  deleteById(id) {
    try {
      const info = this.db.prepare('DELETE FROM opportunities WHERE id = ?').run(id);
      return info.changes > 0;
    } catch (error) {
      console.error(chalk.red('❌ Database deleteById error:'), error.message);
      return false;
    }
  }

  /**
   * Delete opportunities older than specified date
   * @param {string} beforeDate - ISO date string
   * @returns {number} Number of deleted records
   */
  deleteOlderThan(beforeDate) {
    try {
      const info = this.db.prepare('DELETE FROM opportunities WHERE timestamp < ?').run(beforeDate);
      console.log(chalk.yellow(`🗑️ Deleted ${info.changes} old opportunities before ${beforeDate}`));
      return info.changes;
    } catch (error) {
      console.error(chalk.red('❌ Database deleteOlderThan error:'), error.message);
      return 0;
    }
  }

  /**
   * Delete all opportunities (for testing only)
   * @returns {number}
   */
  deleteAll() {
    try {
      const info = this.db.prepare('DELETE FROM opportunities').run();
      console.log(chalk.yellow(`⚠️ Deleted ALL ${info.changes} opportunities`));
      return info.changes;
    } catch (error) {
      console.error(chalk.red('❌ Database deleteAll error:'), error.message);
      return 0;
    }
  }

  // Helper method to prepare parameters for insert
  _prepareParams(data) {
    return {
      type: data.type,
      pair_name: data.pair_name || null,
      buy_dex: data.buy_dex || null,
      sell_dex: data.sell_dex || null,
      buy_price: data.buy_price || null,
      sell_price: data.sell_price || null,
      path: data.path ? JSON.stringify(data.path) : null,
      start_token: data.start_token || null,
      trade_amount_usd: data.trade_amount_usd,
      gross_profit_usd: data.gross_profit_usd,
      swap_fees_usd: data.swap_fees_usd,
      gas_cost_usd: data.gas_cost_usd,
      slippage_usd: data.slippage_usd,
      net_profit_usd: data.net_profit_usd,
      net_profit_percent: data.net_profit_percent,
      is_profitable: data.is_profitable ? 1 : 0,
      was_simulated: data.was_simulated ? 1 : 0,
      gas_price_gwei: data.gas_price_gwei || null,
      eth_price_usd: data.eth_price_usd || null,
      block_number: data.block_number || null,
      simulation_result: data.simulation_result ? JSON.stringify(data.simulation_result) : null,
      metadata: data.metadata ? JSON.stringify(data.metadata) : null,
      scan_id: data.scan_id || null
    };
  }

  // Helper method to parse JSON fields and convert types
  _parseOpportunity(row) {
    if (!row) return null;

    return {
      ...row,
      path: row.path ? JSON.parse(row.path) : null,
      simulation_result: row.simulation_result ? JSON.parse(row.simulation_result) : null,
      metadata: row.metadata ? JSON.parse(row.metadata) : null,
      is_profitable: Boolean(row.is_profitable),
      was_simulated: Boolean(row.was_simulated)
    };
  }
}

module.exports = OpportunityRepository;