/**
 * Response Formatter Utilities
 * Provides consistent API response formatting
 */

function formatSuccess(data, pagination = null, meta = null) {
  const response = {
    success: true,
    data,
    timestamp: new Date().toISOString()
  };

  if (pagination) {
    response.pagination = pagination;
  }

  if (meta) {
    response.meta = meta;
  }

  return response;
}

function formatError(message, code = 'INTERNAL_ERROR', status = 500, details = null) {
  const response = {
    success: false,
    error: {
      code,
      message,
      status
    },
    timestamp: new Date().toISOString()
  };

  if (details && process.env.NODE_ENV === 'development') {
    response.error.details = details;
  }

  return response;
}

function calculatePagination(total, limit, offset) {
  const page = Math.floor(offset / limit) + 1;
  const totalPages = Math.ceil(total / limit);

  return {
    total,
    limit,
    offset,
    page,
    total_pages: totalPages,
    has_next: page < totalPages,
    has_prev: page > 1,
    next_offset: page < totalPages ? offset + limit : null,
    prev_offset: page > 1 ? Math.max(0, offset - limit) : null
  };
}

function formatOpportunityData(opportunity) {
  if (!opportunity) return null;

  return {
    id: opportunity.id,
    timestamp: opportunity.timestamp,
    created_at: opportunity.created_at,
    type: opportunity.type,
    pair_name: opportunity.pair_name,
    
    // DEX-to-DEX specific fields
    buy_dex: opportunity.buy_dex,
    sell_dex: opportunity.sell_dex,
    buy_price: opportunity.buy_price,
    sell_price: opportunity.sell_price,
    
    // Triangular specific fields
    path: opportunity.path,
    start_token: opportunity.start_token,
    
    // Financial metrics
    trade_amount_usd: parseFloat(opportunity.trade_amount_usd) || 0,
    gross_profit_usd: parseFloat(opportunity.gross_profit_usd) || 0,
    swap_fees_usd: parseFloat(opportunity.swap_fees_usd) || 0,
    gas_cost_usd: parseFloat(opportunity.gas_cost_usd) || 0,
    slippage_usd: parseFloat(opportunity.slippage_usd) || 0,
    net_profit_usd: parseFloat(opportunity.net_profit_usd) || 0,
    net_profit_percent: parseFloat(opportunity.net_profit_percent) || 0,
    
    // Status flags
    is_profitable: opportunity.is_profitable,
    was_simulated: opportunity.was_simulated,
    
    // Market data
    gas_price_gwei: opportunity.gas_price_gwei,
    eth_price_usd: opportunity.eth_price_usd,
    block_number: opportunity.block_number,
    
    // Simulation and metadata
    simulation_result: opportunity.simulation_result,
    metadata: opportunity.metadata,
    scan_id: opportunity.scan_id
  };
}

function formatStatsData(stats) {
  if (!stats) return null;

  return {
    summary: {
      total_opportunities: parseInt(stats.total_opportunities) || 0,
      profitable_count: parseInt(stats.profitable_count) || 0,
      unprofitable_count: parseInt(stats.unprofitable_count) || 0,
      profit_rate: parseFloat(stats.profit_rate) || 0,
      success_rate: `${parseFloat(stats.profit_rate) || 0}%`
    },
    
    financial: {
      total_gross_profit_usd: parseFloat(stats.total_gross_profit) || 0,
      total_net_profit_usd: parseFloat(stats.total_net_profit) || 0,
      avg_net_profit_usd: parseFloat(stats.avg_net_profit) || 0,
      avg_profit_percent: parseFloat(stats.avg_profit_percent) || 0,
      max_profit_usd: parseFloat(stats.max_profit) || 0,
      min_profit_usd: parseFloat(stats.min_profit) || 0,
      total_swap_fees_usd: parseFloat(stats.total_swap_fees) || 0,
      total_gas_costs_usd: parseFloat(stats.total_gas_costs) || 0
    },
    
    breakdown: {
      dex_to_dex_count: parseInt(stats.dex_to_dex_count) || 0,
      triangular_count: parseInt(stats.triangular_count) || 0,
      simulated_count: parseInt(stats.simulated_count) || 0
    },
    
    market_data: {
      avg_gas_price_gwei: parseFloat(stats.avg_gas_price) || 0,
      date_range: {
        first_opportunity: stats.first_opportunity,
        last_opportunity: stats.last_opportunity
      }
    },
    
    best_opportunity: stats.best_opportunity ? {
      id: stats.best_opportunity.id,
      type: stats.best_opportunity.type,
      pair_name: stats.best_opportunity.pair_name,
      net_profit_usd: parseFloat(stats.best_opportunity.net_profit_usd) || 0,
      timestamp: stats.best_opportunity.timestamp,
      buy_dex: stats.best_opportunity.buy_dex,
      sell_dex: stats.best_opportunity.sell_dex
    } : null,
    
    efficiency_metrics: stats.efficiency_metrics ? {
      profitable_ratio: stats.efficiency_metrics.profitable_ratio,
      avg_fees_per_trade: parseFloat(stats.efficiency_metrics.avg_fees_per_trade) || 0,
      avg_gas_per_trade: parseFloat(stats.efficiency_metrics.avg_gas_per_trade) || 0
    } : null,
    
    timeframe: stats.timeframe || 'all'
  };
}

function validateAndSanitizeQueryParams(query) {
  const sanitized = {};
  
  // Pagination
  if (query.limit !== undefined) {
    const limit = parseInt(query.limit);
    sanitized.limit = isNaN(limit) ? 50 : Math.min(Math.max(1, limit), 100);
  } else {
    sanitized.limit = 50;
  }
  
  if (query.offset !== undefined) {
    const offset = parseInt(query.offset);
    sanitized.offset = isNaN(offset) ? 0 : Math.max(0, offset);
  } else {
    sanitized.offset = 0;
  }
  
  // Filtering
  if (query.type && ['DEX_TO_DEX', 'TRIANGULAR'].includes(query.type)) {
    sanitized.type = query.type;
  }
  
  if (query.profitable !== undefined) {
    sanitized.profitable = query.profitable === 'true';
  }
  
  if (query.pair_name && typeof query.pair_name === 'string') {
    sanitized.pair_name = query.pair_name.trim();
  }
  
  // Date filtering
  if (query.start_date) {
    const startDate = new Date(query.start_date);
    if (!isNaN(startDate.getTime())) {
      sanitized.start_date = startDate.toISOString();
    }
  }
  
  if (query.end_date) {
    const endDate = new Date(query.end_date);
    if (!isNaN(endDate.getTime())) {
      sanitized.end_date = endDate.toISOString();
    }
  }
  
  // Sorting
  const validOrderBy = ['timestamp', 'net_profit_usd', 'type', 'created_at', 'gross_profit_usd'];
  if (query.order_by && validOrderBy.includes(query.order_by)) {
    sanitized.order_by = query.order_by;
  } else {
    sanitized.order_by = 'timestamp';
  }
  
  if (query.order_dir && ['ASC', 'DESC'].includes(query.order_dir.toUpperCase())) {
    sanitized.order_dir = query.order_dir.toUpperCase();
  } else {
    sanitized.order_dir = 'DESC';
  }
  
  return sanitized;
}

function createApiMeta(endpoint, params = {}) {
  return {
    endpoint,
    version: '1.0',
    request_params: params,
    server_time: new Date().toISOString()
  };
}

module.exports = {
  formatSuccess,
  formatError,
  calculatePagination,
  formatOpportunityData,
  formatStatsData,
  validateAndSanitizeQueryParams,
  createApiMeta
};