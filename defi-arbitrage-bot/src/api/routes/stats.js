const express = require('express');
const { formatSuccess, formatStatsData, createApiMeta } = require('../utils/responseFormatter');
const { 
  validateDateRange, 
  validateOptionalDateRange,
  validateTimeframe,
  validateNumericParam
} = require('../middleware/validator');
const { asyncHandler, handleDatabaseError } = require('../middleware/errorHandler');

function createStatsRoutes(dbOrRepository) {
  const router = express.Router();
  
  // Handle both SQLite connection and repository objects
  let repository;
  if (dbOrRepository && typeof dbOrRepository.create === 'function') {
    // It's already a repository
    repository = dbOrRepository;
  } else {
    // It's a database connection, create SQLite repository
    const OpportunityRepository = require('../../database/opportunityRepository');
    repository = new OpportunityRepository(dbOrRepository);
  }

  /**
   * GET /api/stats
   * Complete statistics with optional timeframe
   */
  router.get('/', 
    validateTimeframe,
    asyncHandler(async (req, res) => {
      try {
        const timeframe = req.query.timeframe || 'all';
        const stats = await repository.getStats(timeframe);
        
        if (!stats) {
          const emptyStats = {
            total_opportunities: 0,
            profitable_count: 0,
            unprofitable_count: 0,
            profit_rate: '0.00',
            total_gross_profit: 0,
            total_net_profit: 0,
            avg_net_profit: 0
          };
          const formattedData = formatStatsData(emptyStats);
          const meta = createApiMeta('/api/stats', { timeframe });
          return res.json(formatSuccess(formattedData, null, meta));
        }

        const formattedData = formatStatsData(stats);
        const meta = createApiMeta('/api/stats', { timeframe });

        res.json(formatSuccess(formattedData, null, meta));
      } catch (error) {
        throw handleDatabaseError('getStats', error);
      }
    })
  );

  /**
   * GET /api/stats/summary
   * Quick summary for dashboard
   */
  router.get('/summary', 
    validateTimeframe,
    asyncHandler(async (req, res) => {
      try {
        const timeframe = req.query.timeframe || 'all';
        const stats = await repository.getStats(timeframe);
        
        if (!stats) {
          const summary = {
            total: 0,
            profitable: 0,
            profit_rate: '0.00%',
            total_profit: '$0.00',
            avg_profit: '$0.00',
            best_profit: '$0.00',
            timeframe
          };
          const meta = createApiMeta('/api/stats/summary', { timeframe });
          return res.json(formatSuccess(summary, null, meta));
        }
        
        const summary = {
          total: parseInt(stats.total_opportunities) || 0,
          profitable: parseInt(stats.profitable_count) || 0,
          profit_rate: `${parseFloat(stats.profit_rate) || 0}%`,
          total_profit: `$${(parseFloat(stats.total_net_profit) || 0).toFixed(2)}`,
          avg_profit: `$${(parseFloat(stats.avg_net_profit) || 0).toFixed(2)}`,
          best_profit: stats.best_opportunity 
            ? `$${(parseFloat(stats.best_opportunity.net_profit_usd) || 0).toFixed(2)}`
            : '$0.00',
          efficiency: {
            avg_fees_per_trade: `$${parseFloat(stats.efficiency_metrics?.avg_fees_per_trade) || 0}`,
            avg_gas_per_trade: `$${parseFloat(stats.efficiency_metrics?.avg_gas_per_trade) || 0}`
          },
          timeframe
        };

        const meta = createApiMeta('/api/stats/summary', { timeframe });
        res.json(formatSuccess(summary, null, meta));
      } catch (error) {
        throw handleDatabaseError('getStats summary', error);
      }
    })
  );

  /**
   * GET /api/stats/by-date
   * Statistics by date range
   */
  router.get('/by-date', 
    validateDateRange,
    asyncHandler(async (req, res) => {
      try {
        const { start_date, end_date } = req.query;
        const opportunities = await repository.findByDateRange(start_date, end_date);

        // Calculate stats for this range
        const total = opportunities.length;
        const profitable = opportunities.filter(o => o.is_profitable).length;
        const unprofitable = total - profitable;
        
        const financialMetrics = opportunities.reduce((acc, o) => {
          acc.totalGrossProfit += parseFloat(o.gross_profit_usd) || 0;
          acc.totalNetProfit += parseFloat(o.net_profit_usd) || 0;
          acc.totalSwapFees += parseFloat(o.swap_fees_usd) || 0;
          acc.totalGasCosts += parseFloat(o.gas_cost_usd) || 0;
          acc.totalSlippage += parseFloat(o.slippage_usd) || 0;
          return acc;
        }, {
          totalGrossProfit: 0,
          totalNetProfit: 0,
          totalSwapFees: 0,
          totalGasCosts: 0,
          totalSlippage: 0
        });

        const avgNetProfit = total > 0 ? financialMetrics.totalNetProfit / total : 0;
        const profitRate = total > 0 ? ((profitable / total) * 100).toFixed(2) : '0.00';

        // Find best and worst opportunities
        const sortedByProfit = opportunities.sort((a, b) => 
          parseFloat(b.net_profit_usd) - parseFloat(a.net_profit_usd)
        );

        const stats = {
          date_range: { start_date, end_date },
          summary: {
            total_opportunities: total,
            profitable_count: profitable,
            unprofitable_count: unprofitable,
            profit_rate: profitRate,
            success_rate: `${profitRate}%`
          },
          financial: {
            total_gross_profit_usd: financialMetrics.totalGrossProfit.toFixed(2),
            total_net_profit_usd: financialMetrics.totalNetProfit.toFixed(2),
            avg_net_profit_usd: avgNetProfit.toFixed(2),
            total_swap_fees_usd: financialMetrics.totalSwapFees.toFixed(2),
            total_gas_costs_usd: financialMetrics.totalGasCosts.toFixed(2),
            total_slippage_usd: financialMetrics.totalSlippage.toFixed(2)
          },
          breakdown: {
            dex_to_dex_count: opportunities.filter(o => o.type === 'DEX_TO_DEX').length,
            triangular_count: opportunities.filter(o => o.type === 'TRIANGULAR').length,
            simulated_count: opportunities.filter(o => o.was_simulated).length
          },
          best_opportunity: sortedByProfit.length > 0 ? {
            id: sortedByProfit[0].id,
            type: sortedByProfit[0].type,
            pair_name: sortedByProfit[0].pair_name,
            net_profit_usd: parseFloat(sortedByProfit[0].net_profit_usd),
            timestamp: sortedByProfit[0].timestamp
          } : null,
          worst_opportunity: sortedByProfit.length > 0 ? {
            id: sortedByProfit[sortedByProfit.length - 1].id,
            type: sortedByProfit[sortedByProfit.length - 1].type,
            pair_name: sortedByProfit[sortedByProfit.length - 1].pair_name,
            net_profit_usd: parseFloat(sortedByProfit[sortedByProfit.length - 1].net_profit_usd),
            timestamp: sortedByProfit[sortedByProfit.length - 1].timestamp
          } : null
        };

        const meta = createApiMeta('/api/stats/by-date', { start_date, end_date, records_analyzed: total });
        res.json(formatSuccess(stats, null, meta));
      } catch (error) {
        throw handleDatabaseError('date range stats', error);
      }
    })
  );

  /**
   * GET /api/stats/by-type
   * Statistics grouped by opportunity type
   */
  router.get('/by-type', 
    validateTimeframe,
    asyncHandler(async (req, res) => {
      try {
        const timeframe = req.query.timeframe || 'all';
        
        const dexToDex = await repository.findByType('DEX_TO_DEX', 5000);
        const triangular = await repository.findByType('TRIANGULAR', 5000);

        const calculateTypeStats = (opportunities, type) => {
          const total = opportunities.length;
          const profitable = opportunities.filter(o => o.is_profitable).length;
          const totalProfit = opportunities.reduce((sum, o) => sum + (parseFloat(o.net_profit_usd) || 0), 0);
          const totalGrossProfit = opportunities.reduce((sum, o) => sum + (parseFloat(o.gross_profit_usd) || 0), 0);
          const avgProfit = total > 0 ? totalProfit / total : 0;
          const avgGrossProfit = total > 0 ? totalGrossProfit / total : 0;
          
          const sortedByProfit = opportunities.sort((a, b) => 
            parseFloat(b.net_profit_usd) - parseFloat(a.net_profit_usd)
          );

          return {
            type,
            summary: {
              count: total,
              profitable: profitable,
              profit_rate: total > 0 ? ((profitable / total) * 100).toFixed(2) : '0.00',
              success_rate: total > 0 ? `${((profitable / total) * 100).toFixed(2)}%` : '0.00%'
            },
            financial: {
              total_profit_usd: totalProfit.toFixed(2),
              total_gross_profit_usd: totalGrossProfit.toFixed(2),
              avg_profit_usd: avgProfit.toFixed(2),
              avg_gross_profit_usd: avgGrossProfit.toFixed(2)
            },
            best_opportunity: sortedByProfit.length > 0 ? {
              id: sortedByProfit[0].id,
              net_profit_usd: parseFloat(sortedByProfit[0].net_profit_usd),
              pair_name: sortedByProfit[0].pair_name,
              timestamp: sortedByProfit[0].timestamp
            } : null,
            pair_breakdown: this.getPairBreakdown(opportunities)
          };
        };

        const stats = {
          timeframe,
          DEX_TO_DEX: calculateTypeStats(dexToDex, 'DEX_TO_DEX'),
          TRIANGULAR: calculateTypeStats(triangular, 'TRIANGULAR'),
          comparison: {
            total_dex_to_dex: dexToDex.length,
            total_triangular: triangular.length,
            dex_to_dex_percentage: dexToDex.length + triangular.length > 0 
              ? ((dexToDex.length / (dexToDex.length + triangular.length)) * 100).toFixed(2) + '%'
              : '0.00%',
            triangular_percentage: dexToDex.length + triangular.length > 0 
              ? ((triangular.length / (dexToDex.length + triangular.length)) * 100).toFixed(2) + '%'
              : '0.00%'
          }
        };

        const meta = createApiMeta('/api/stats/by-type', { timeframe });
        res.json(formatSuccess(stats, null, meta));
      } catch (error) {
        throw handleDatabaseError('type stats', error);
      }
    })
  );

  /**
   * GET /api/stats/pairs
   * Pair performance analysis
   */
  router.get('/pairs', 
    validateNumericParam('limit', 1, 50),
    asyncHandler(async (req, res) => {
      try {
        const limit = req.query.limit || 10;
        const pairAnalysis = await repository.getPairAnalysis(limit);

        const enhancedAnalysis = pairAnalysis.map(pair => ({
          ...pair,
          profit_rate_numeric: parseFloat(pair.profit_rate.replace('%', '')),
          avg_profit_formatted: `$${parseFloat(pair.avg_profit).toFixed(2)}`,
          total_profit_formatted: `$${parseFloat(pair.total_profit).toFixed(2)}`,
          best_profit_formatted: `$${parseFloat(pair.best_profit).toFixed(2)}`,
          worst_profit_formatted: `$${parseFloat(pair.worst_profit).toFixed(2)}`,
          efficiency_score: this.calculateEfficiencyScore(pair)
        }));

        // Sort by total opportunities by default
        enhancedAnalysis.sort((a, b) => b.total_opportunities - a.total_opportunities);

        const meta = createApiMeta('/api/stats/pairs', { 
          limit, 
          total_pairs_analyzed: enhancedAnalysis.length 
        });

        res.json(formatSuccess(enhancedAnalysis, null, meta));
      } catch (error) {
        throw handleDatabaseError('pair analysis', error);
      }
    })
  );

  /**
   * GET /api/stats/performance
   * Overall bot performance metrics
   */
  router.get('/performance', 
    validateTimeframe,
    asyncHandler(async (req, res) => {
      try {
        const timeframe = req.query.timeframe || 'all';
        const stats = await repository.getStats(timeframe);

        if (!stats) {
          const emptyPerformance = {
            timeframe,
            efficiency: { overall_score: 0, grade: 'N/A' },
            profitability: { roi: '0.00%', hit_rate: '0.00%' },
            costs: { avg_gas_cost: '$0.00', avg_swap_fees: '$0.00' },
            activity: { total_opportunities: 0, avg_daily: 0 }
          };
          const meta = createApiMeta('/api/stats/performance', { timeframe });
          return res.json(formatSuccess(emptyPerformance, null, meta));
        }

        const performance = {
          timeframe,
          efficiency: {
            overall_score: this.calculateOverallEfficiencyScore(stats),
            grade: this.getEfficiencyGrade(stats),
            profit_rate: parseFloat(stats.profit_rate) || 0,
            avg_profit_per_opportunity: parseFloat(stats.avg_net_profit) || 0
          },
          profitability: {
            total_net_profit: `$${(parseFloat(stats.total_net_profit) || 0).toFixed(2)}`,
            roi: `${((parseFloat(stats.total_net_profit) || 0) / Math.max((parseFloat(stats.total_gross_profit) || 1), 1) * 100).toFixed(2)}%`,
            hit_rate: `${parseFloat(stats.profit_rate) || 0}%`,
            best_trade: stats.best_opportunity ? `$${parseFloat(stats.best_opportunity.net_profit_usd).toFixed(2)}` : '$0.00'
          },
          costs: {
            total_gas_costs: `$${(parseFloat(stats.total_gas_costs) || 0).toFixed(2)}`,
            total_swap_fees: `$${(parseFloat(stats.total_swap_fees) || 0).toFixed(2)}`,
            avg_gas_cost: `$${parseFloat(stats.efficiency_metrics?.avg_gas_per_trade) || 0}`,
            avg_swap_fees: `$${parseFloat(stats.efficiency_metrics?.avg_fees_per_trade) || 0}`,
            cost_efficiency: this.calculateCostEfficiency(stats)
          },
          activity: {
            total_opportunities: parseInt(stats.total_opportunities) || 0,
            dex_to_dex_count: parseInt(stats.dex_to_dex_count) || 0,
            triangular_count: parseInt(stats.triangular_count) || 0,
            simulated_count: parseInt(stats.simulated_count) || 0,
            avg_daily_opportunities: parseFloat(stats.avg_daily_opportunities) || 0
          },
          market_conditions: {
            avg_gas_price: `${parseFloat(stats.avg_gas_price) || 0} gwei`,
            date_range: {
              first: stats.first_opportunity,
              last: stats.last_opportunity
            }
          }
        };

        const meta = createApiMeta('/api/stats/performance', { timeframe });
        res.json(formatSuccess(performance, null, meta));
      } catch (error) {
        throw handleDatabaseError('performance stats', error);
      }
    })
  );

  /**
   * GET /api/stats/trends
   * Time-based trends analysis
   */
  router.get('/trends',
    validateOptionalDateRange,
    asyncHandler(async (req, res) => {
      try {
        const { start_date, end_date } = req.query;
        
        // Get opportunities in date range or all
        let opportunities;
        if (start_date && end_date) {
          opportunities = await repository.findByDateRange(start_date, end_date);
        } else {
          opportunities = await repository.findAll({ limit: 10000, offset: 0 });
        }

        // Group by day for trend analysis
        const dailyStats = {};
        
        opportunities.forEach(opp => {
          const date = new Date(opp.timestamp).toISOString().split('T')[0];
          
          if (!dailyStats[date]) {
            dailyStats[date] = {
              date,
              count: 0,
              profitable: 0,
              total_profit: 0,
              total_gross_profit: 0,
              dex_to_dex: 0,
              triangular: 0
            };
          }
          
          dailyStats[date].count++;
          if (opp.is_profitable) dailyStats[date].profitable++;
          dailyStats[date].total_profit += parseFloat(opp.net_profit_usd) || 0;
          dailyStats[date].total_gross_profit += parseFloat(opp.gross_profit_usd) || 0;
          if (opp.type === 'DEX_TO_DEX') dailyStats[date].dex_to_dex++;
          if (opp.type === 'TRIANGULAR') dailyStats[date].triangular++;
        });

        // Convert to array and sort by date
        const trends = Object.values(dailyStats)
          .map(day => ({
            ...day,
            profit_rate: day.count > 0 ? ((day.profitable / day.count) * 100).toFixed(2) : '0.00',
            avg_profit: day.count > 0 ? (day.total_profit / day.count).toFixed(2) : '0.00'
          }))
          .sort((a, b) => new Date(a.date) - new Date(b.date));

        // Calculate trend indicators
        const trendAnalysis = {
          total_days: trends.length,
          avg_opportunities_per_day: trends.length > 0 
            ? (trends.reduce((sum, day) => sum + day.count, 0) / trends.length).toFixed(2)
            : '0.00',
          avg_profit_per_day: trends.length > 0 
            ? (trends.reduce((sum, day) => sum + day.total_profit, 0) / trends.length).toFixed(2)
            : '0.00',
          most_active_day: trends.length > 0 
            ? trends.reduce((max, day) => day.count > max.count ? day : max, trends[0])
            : null,
          most_profitable_day: trends.length > 0 
            ? trends.reduce((max, day) => day.total_profit > max.total_profit ? day : max, trends[0])
            : null
        };

        const data = {
          date_range: {
            start: start_date || (trends.length > 0 ? trends[0].date : null),
            end: end_date || (trends.length > 0 ? trends[trends.length - 1].date : null)
          },
          daily_trends: trends,
          analysis: trendAnalysis
        };

        const meta = createApiMeta('/api/stats/trends', { 
          days_analyzed: trends.length,
          date_filter: start_date && end_date ? 'custom' : 'all_time'
        });

        res.json(formatSuccess(data, null, meta));
      } catch (error) {
        throw handleDatabaseError('trends analysis', error);
      }
    })
  );

  // Helper methods for calculations
  function calculateEfficiencyScore(pair) {
    const profitRate = parseFloat(pair.profit_rate.replace('%', ''));
    const avgProfit = parseFloat(pair.avg_profit);
    const totalOpportunities = parseInt(pair.total_opportunities);
    
    // Simple efficiency score: (profit_rate * avg_profit * log(opportunities)) / 100
    return totalOpportunities > 0 
      ? ((profitRate * Math.max(avgProfit, 0) * Math.log10(totalOpportunities + 1)) / 100).toFixed(2)
      : '0.00';
  }

  function calculateOverallEfficiencyScore(stats) {
    const profitRate = parseFloat(stats.profit_rate) || 0;
    const avgProfit = parseFloat(stats.avg_net_profit) || 0;
    const totalOpportunities = parseInt(stats.total_opportunities) || 0;
    
    if (totalOpportunities === 0) return 0;
    
    // Overall efficiency score
    return ((profitRate * Math.max(avgProfit, 0) * Math.log10(totalOpportunities + 1)) / 1000).toFixed(2);
  }

  function getEfficiencyGrade(stats) {
    const score = parseFloat(this.calculateOverallEfficiencyScore(stats));
    
    if (score >= 5) return 'A+';
    if (score >= 4) return 'A';
    if (score >= 3) return 'B+';
    if (score >= 2) return 'B';
    if (score >= 1) return 'C+';
    if (score >= 0.5) return 'C';
    return 'D';
  }

  function calculateCostEfficiency(stats) {
    const totalProfit = parseFloat(stats.total_net_profit) || 0;
    const totalCosts = (parseFloat(stats.total_gas_costs) || 0) + (parseFloat(stats.total_swap_fees) || 0);
    
    if (totalCosts === 0) return totalProfit > 0 ? 'Excellent' : 'No Data';
    
    const ratio = totalProfit / totalCosts;
    
    if (ratio >= 5) return 'Excellent';
    if (ratio >= 2) return 'Good';
    if (ratio >= 1) return 'Fair';
    if (ratio >= 0.5) return 'Poor';
    return 'Very Poor';
  }

  function getPairBreakdown(opportunities) {
    const breakdown = {};
    
    opportunities.forEach(opp => {
      const pairName = opp.pair_name || 'Unknown';
      if (!breakdown[pairName]) {
        breakdown[pairName] = { count: 0, profitable: 0, total_profit: 0 };
      }
      breakdown[pairName].count++;
      if (opp.is_profitable) breakdown[pairName].profitable++;
      breakdown[pairName].total_profit += parseFloat(opp.net_profit_usd) || 0;
    });
    
    return Object.entries(breakdown)
      .map(([pair, data]) => ({
        pair,
        count: data.count,
        profit_rate: data.count > 0 ? ((data.profitable / data.count) * 100).toFixed(2) + '%' : '0.00%',
        total_profit: data.total_profit.toFixed(2)
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10); // Top 10 pairs
  }

  return router;
}

module.exports = createStatsRoutes;