const { Opportunity } = require('./mongoSchema');
const chalk = require('chalk');

class MongoOpportunityRepository {
  constructor(mongoConnectionManager) {
    this.connectionManager = mongoConnectionManager;
  }

  // Create a new opportunity
  async create(opportunityData) {
    try {
      // Ensure connection is available
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const opportunity = new Opportunity(opportunityData);
      const saved = await opportunity.save();
      
      // Increment query counter
      this.connectionManager.stats.totalQueries++;
      
      return saved._id.toString();
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB create error:'), error.message);
      throw error;
    }
  }

  // Find opportunity by ID
  async findById(id) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const opportunity = await Opportunity.findById(id);
      this.connectionManager.stats.totalQueries++;
      
      return opportunity ? opportunity.toFormattedObject() : null;
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB findById error:'), error.message);
      return null;
    }
  }

  // Find all opportunities with pagination
  async findAll(options = {}) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const {
        limit = 100,
        offset = 0,
        orderBy = 'createdAt',
        orderDir = 'DESC'
      } = options;

      const sortOrder = orderDir === 'ASC' ? 1 : -1;
      const sortField = orderBy === 'timestamp' ? 'createdAt' : orderBy;

      const opportunities = await Opportunity.find({})
        .sort({ [sortField]: sortOrder })
        .skip(offset)
        .limit(limit);

      this.connectionManager.stats.totalQueries++;
      
      return opportunities.map(opp => opp.toFormattedObject());
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB findAll error:'), error.message);
      return [];
    }
  }

  // Find profitable opportunities
  async findProfitable(limit = 100, minProfitUSD = 0) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const opportunities = await Opportunity.findProfitable(limit, minProfitUSD);
      this.connectionManager.stats.totalQueries++;
      
      return opportunities.map(opp => opp.toFormattedObject());
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB findProfitable error:'), error.message);
      return [];
    }
  }

  // Find by type
  async findByType(type, limit = 100) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const opportunities = await Opportunity.findByType(type, limit);
      this.connectionManager.stats.totalQueries++;
      
      return opportunities.map(opp => opp.toFormattedObject());
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB findByType error:'), error.message);
      return [];
    }
  }

  // Find by pair
  async findByPair(pairName, limit = 100) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const opportunities = await Opportunity.findByPair(pairName, limit);
      this.connectionManager.stats.totalQueries++;
      
      return opportunities.map(opp => opp.toFormattedObject());
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB findByPair error:'), error.message);
      return [];
    }
  }

  // Find by scan ID
  async findByScanId(scanId) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const opportunities = await Opportunity.findByScanId(scanId);
      this.connectionManager.stats.totalQueries++;
      
      return opportunities.map(opp => opp.toFormattedObject());
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB findByScanId error:'), error.message);
      return [];
    }
  }

  // Find by date range
  async findByDateRange(startDate, endDate, limit = 1000) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const opportunities = await Opportunity.findByDateRange(startDate, endDate, limit);
      this.connectionManager.stats.totalQueries++;
      
      return opportunities.map(opp => opp.toFormattedObject());
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB findByDateRange error:'), error.message);
      return [];
    }
  }

  // Find latest opportunities
  async findLatest(limit = 10) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const opportunities = await Opportunity.findLatest(limit);
      this.connectionManager.stats.totalQueries++;
      
      return opportunities.map(opp => opp.toFormattedObject());
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB findLatest error:'), error.message);
      return [];
    }
  }

  // Find top profitable
  async findTopProfitable(limit = 10, timeframe = 'all') {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const opportunities = await Opportunity.findTopProfitable(limit, timeframe);
      this.connectionManager.stats.totalQueries++;
      
      return opportunities.map(opp => opp.toFormattedObject());
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB findTopProfitable error:'), error.message);
      return [];
    }
  }

  // Update opportunity
  async update(id, updateData) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const result = await Opportunity.findByIdAndUpdate(
        id, 
        updateData, 
        { new: true, runValidators: true }
      );
      
      this.connectionManager.stats.totalQueries++;
      
      return result !== null;
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB update error:'), error.message);
      return false;
    }
  }

  // Delete opportunity
  async delete(id) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const result = await Opportunity.findByIdAndDelete(id);
      this.connectionManager.stats.totalQueries++;
      
      return result !== null;
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB delete error:'), error.message);
      return false;
    }
  }

  // Count total opportunities
  async count() {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const count = await Opportunity.countDocuments({});
      this.connectionManager.stats.totalQueries++;
      
      return count;
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB count error:'), error.message);
      return 0;
    }
  }

  // Count profitable opportunities
  async countProfitable() {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const count = await Opportunity.countDocuments({ is_profitable: true });
      this.connectionManager.stats.totalQueries++;
      
      return count;
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB countProfitable error:'), error.message);
      return 0;
    }
  }

  // Get comprehensive statistics
  async getStats(timeframe = 'all') {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      // Build time filter
      let timeFilter = {};
      if (timeframe !== 'all') {
        const now = new Date();
        let startDate;
        
        switch (timeframe) {
          case 'hour':
            startDate = new Date(now.getTime() - 60 * 60 * 1000);
            break;
          case 'day':
            startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
            break;
          case 'week':
            startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            break;
          case 'month':
            startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            break;
        }
        
        if (startDate) {
          timeFilter.createdAt = { $gte: startDate };
        }
      }

      // Aggregate statistics
      const pipeline = [
        { $match: timeFilter },
        {
          $group: {
            _id: null,
            total_opportunities: { $sum: 1 },
            profitable_count: {
              $sum: { $cond: [{ $eq: ['$is_profitable', true] }, 1, 0] }
            },
            total_gross_profit: { $sum: '$gross_profit_usd' },
            total_net_profit: { $sum: '$net_profit_usd' },
            total_swap_fees: { $sum: '$swap_fees_usd' },
            total_gas_costs: { $sum: '$gas_cost_usd' },
            total_slippage: { $sum: '$slippage_usd' },
            avg_gas_price: { $avg: '$gas_price_gwei' },
            dex_to_dex_count: {
              $sum: { $cond: [{ $eq: ['$type', 'DEX_TO_DEX'] }, 1, 0] }
            },
            triangular_count: {
              $sum: { $cond: [{ $eq: ['$type', 'TRIANGULAR'] }, 1, 0] }
            },
            simulated_count: {
              $sum: { $cond: [{ $eq: ['$was_simulated', true] }, 1, 0] }
            },
            max_profit: { $max: '$net_profit_usd' },
            min_profit: { $min: '$net_profit_usd' },
            first_opportunity: { $min: '$createdAt' },
            last_opportunity: { $max: '$createdAt' }
          }
        }
      ];

      const [stats] = await Opportunity.aggregate(pipeline);
      
      if (!stats) {
        return null;
      }

      // Calculate derived metrics
      const profitRate = stats.total_opportunities > 0 
        ? ((stats.profitable_count / stats.total_opportunities) * 100).toFixed(2)
        : '0.00';
        
      const avgNetProfit = stats.total_opportunities > 0 
        ? stats.total_net_profit / stats.total_opportunities 
        : 0;

      const avgDailyOpportunities = timeframe === 'all' && stats.first_opportunity 
        ? stats.total_opportunities / Math.max(1, Math.ceil((stats.last_opportunity - stats.first_opportunity) / (1000 * 60 * 60 * 24)))
        : 0;

      // Get best opportunity
      const bestOpportunity = await Opportunity.findOne(timeFilter)
        .sort({ net_profit_usd: -1 })
        .limit(1);

      this.connectionManager.stats.totalQueries += 2; // For aggregate + findOne

      return {
        total_opportunities: stats.total_opportunities,
        profitable_count: stats.profitable_count,
        unprofitable_count: stats.total_opportunities - stats.profitable_count,
        profit_rate: profitRate,
        total_gross_profit: stats.total_gross_profit,
        total_net_profit: stats.total_net_profit,
        total_swap_fees: stats.total_swap_fees,
        total_gas_costs: stats.total_gas_costs,
        total_slippage: stats.total_slippage,
        avg_net_profit: avgNetProfit,
        avg_gas_price: stats.avg_gas_price || 0,
        dex_to_dex_count: stats.dex_to_dex_count,
        triangular_count: stats.triangular_count,
        simulated_count: stats.simulated_count,
        max_profit: stats.max_profit,
        min_profit: stats.min_profit,
        avg_daily_opportunities: avgDailyOpportunities,
        first_opportunity: stats.first_opportunity,
        last_opportunity: stats.last_opportunity,
        best_opportunity: bestOpportunity ? {
          id: bestOpportunity._id.toString(),
          net_profit_usd: bestOpportunity.net_profit_usd,
          type: bestOpportunity.type,
          pair_name: bestOpportunity.pair_name,
          timestamp: bestOpportunity.createdAt
        } : null,
        efficiency_metrics: {
          avg_fees_per_trade: stats.total_opportunities > 0 ? stats.total_swap_fees / stats.total_opportunities : 0,
          avg_gas_per_trade: stats.total_opportunities > 0 ? stats.total_gas_costs / stats.total_opportunities : 0
        }
      };
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB getStats error:'), error.message);
      return null;
    }
  }

  // Get pair analysis
  async getPairAnalysis(limit = 10) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const pipeline = [
        {
          $match: {
            pair_name: { $ne: null, $exists: true }
          }
        },
        {
          $group: {
            _id: '$pair_name',
            total_opportunities: { $sum: 1 },
            profitable_count: {
              $sum: { $cond: [{ $eq: ['$is_profitable', true] }, 1, 0] }
            },
            total_profit: { $sum: '$net_profit_usd' },
            avg_profit: { $avg: '$net_profit_usd' },
            best_profit: { $max: '$net_profit_usd' },
            worst_profit: { $min: '$net_profit_usd' },
            avg_trade_amount: { $avg: '$trade_amount_usd' }
          }
        },
        {
          $project: {
            pair_name: '$_id',
            total_opportunities: 1,
            profitable_count: 1,
            profit_rate: {
              $concat: [
                {
                  $toString: {
                    $round: [
                      { $multiply: [{ $divide: ['$profitable_count', '$total_opportunities'] }, 100] },
                      2
                    ]
                  }
                },
                '%'
              ]
            },
            total_profit: { $round: ['$total_profit', 2] },
            avg_profit: { $round: ['$avg_profit', 2] },
            best_profit: { $round: ['$best_profit', 2] },
            worst_profit: { $round: ['$worst_profit', 2] },
            avg_trade_amount: { $round: ['$avg_trade_amount', 2] },
            _id: 0
          }
        },
        {
          $sort: { total_opportunities: -1 }
        },
        {
          $limit: limit
        }
      ];

      const analysis = await Opportunity.aggregate(pipeline);
      this.connectionManager.stats.totalQueries++;
      
      return analysis;
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB getPairAnalysis error:'), error.message);
      return [];
    }
  }

  // Clean up old opportunities (older than specified days)
  async cleanup(daysToKeep = 30) {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      const result = await Opportunity.deleteMany({
        createdAt: { $lt: cutoffDate }
      });

      this.connectionManager.stats.totalQueries++;
      
      console.log(chalk.blue(`🧹 Cleaned up ${result.deletedCount} old opportunities (older than ${daysToKeep} days)`));
      
      return result.deletedCount;
    } catch (error) {
      this.connectionManager.stats.failedQueries++;
      console.error(chalk.red('❌ MongoDB cleanup error:'), error.message);
      return 0;
    }
  }

  // Create database indexes for optimal performance
  async createIndexes() {
    try {
      if (!this.connectionManager.isConnected) {
        throw new Error('MongoDB not connected');
      }

      console.log(chalk.blue('📊 Creating MongoDB indexes...'));

      // The indexes are already defined in the schema
      // This method can be used to ensure they exist
      await Opportunity.createIndexes();
      
      console.log(chalk.green('✅ MongoDB indexes created successfully'));
      
      return true;
    } catch (error) {
      console.error(chalk.red('❌ Error creating MongoDB indexes:'), error.message);
      return false;
    }
  }
}

module.exports = MongoOpportunityRepository;