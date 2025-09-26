const mongoose = require('mongoose');

// Opportunity Schema
const opportunitySchema = new mongoose.Schema({
  type: {
    type: String,
    required: true,
    enum: ['DEX_TO_DEX', 'TRIANGULAR'],
    index: true
  },
  pair_name: {
    type: String,
    default: null,
    index: true
  },
  buy_dex: {
    type: String,
    default: null
  },
  sell_dex: {
    type: String,
    default: null
  },
  buy_price: {
    type: Number,
    default: null
  },
  sell_price: {
    type: Number,
    default: null
  },
  path: {
    type: [String],
    default: null
  },
  start_token: {
    type: String,
    default: null
  },
  trade_amount_usd: {
    type: Number,
    required: true,
    min: 0
  },
  gross_profit_usd: {
    type: Number,
    required: true,
    default: 0
  },
  swap_fees_usd: {
    type: Number,
    required: true,
    default: 0
  },
  gas_cost_usd: {
    type: Number,
    required: true,
    default: 0
  },
  slippage_usd: {
    type: Number,
    required: true,
    default: 0
  },
  net_profit_usd: {
    type: Number,
    required: true,
    default: 0,
    index: true
  },
  net_profit_percent: {
    type: Number,
    required: true,
    default: 0
  },
  is_profitable: {
    type: Boolean,
    required: true,
    default: false,
    index: true
  },
  was_simulated: {
    type: Boolean,
    required: true,
    default: false,
    index: true
  },
  gas_price_gwei: {
    type: Number,
    required: true,
    default: 0
  },
  eth_price_usd: {
    type: Number,
    required: true,
    default: 0
  },
  block_number: {
    type: Number,
    required: true,
    index: true
  },
  simulation_result: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  scan_id: {
    type: String,
    required: true,
    index: true
  }
}, {
  timestamps: true, // Automatically adds createdAt and updatedAt
  collection: 'opportunities'
});

// Compound indexes for better query performance
opportunitySchema.index({ type: 1, is_profitable: 1 });
opportunitySchema.index({ pair_name: 1, createdAt: -1 });
opportunitySchema.index({ scan_id: 1, createdAt: -1 });
opportunitySchema.index({ net_profit_usd: -1, createdAt: -1 });
opportunitySchema.index({ is_profitable: 1, net_profit_usd: -1 });
opportunitySchema.index({ createdAt: -1, type: 1 });
opportunitySchema.index({ block_number: -1 });
opportunitySchema.index({ gas_price_gwei: 1, createdAt: -1 });

// Virtual for timestamp (for backward compatibility with SQLite schema)
opportunitySchema.virtual('timestamp').get(function() {
  return this.createdAt;
});

// Ensure virtual fields are serialized
opportunitySchema.set('toJSON', { virtuals: true });
opportunitySchema.set('toObject', { virtuals: true });

// Pre-save middleware to calculate derived fields
opportunitySchema.pre('save', function(next) {
  // Calculate net profit if not set
  if (this.gross_profit_usd !== undefined && 
      this.swap_fees_usd !== undefined && 
      this.gas_cost_usd !== undefined && 
      this.slippage_usd !== undefined) {
    this.net_profit_usd = this.gross_profit_usd - this.swap_fees_usd - this.gas_cost_usd - this.slippage_usd;
  }
  
  // Set is_profitable based on net profit
  this.is_profitable = this.net_profit_usd > 0;
  
  // Calculate net profit percentage
  if (this.trade_amount_usd > 0) {
    this.net_profit_percent = (this.net_profit_usd / this.trade_amount_usd) * 100;
  }
  
  next();
});

// Static methods for common queries
opportunitySchema.statics.findProfitable = function(limit = 100, minProfitUSD = 0) {
  return this.find({ 
    is_profitable: true,
    net_profit_usd: { $gte: minProfitUSD }
  })
  .sort({ net_profit_usd: -1 })
  .limit(limit);
};

opportunitySchema.statics.findByType = function(type, limit = 100) {
  return this.find({ type })
    .sort({ createdAt: -1 })
    .limit(limit);
};

opportunitySchema.statics.findByPair = function(pairName, limit = 100) {
  return this.find({ pair_name: pairName })
    .sort({ createdAt: -1 })
    .limit(limit);
};

opportunitySchema.statics.findByScanId = function(scanId) {
  return this.find({ scan_id: scanId })
    .sort({ createdAt: -1 });
};

opportunitySchema.statics.findByDateRange = function(startDate, endDate, limit = 1000) {
  return this.find({
    createdAt: {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    }
  })
  .sort({ createdAt: -1 })
  .limit(limit);
};

opportunitySchema.statics.findLatest = function(limit = 10) {
  return this.find({})
    .sort({ createdAt: -1 })
    .limit(limit);
};

opportunitySchema.statics.findTopProfitable = function(limit = 10, timeframe = 'all') {
  let query = { is_profitable: true };
  
  // Add timeframe filter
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
      default:
        break;
    }
    
    if (startDate) {
      query.createdAt = { $gte: startDate };
    }
  }
  
  return this.find(query)
    .sort({ net_profit_usd: -1 })
    .limit(limit);
};

// Instance methods
opportunitySchema.methods.toFormattedObject = function() {
  const obj = this.toObject();
  
  // Format for API response
  return {
    id: obj._id.toString(),
    type: obj.type,
    pair_name: obj.pair_name,
    buy_dex: obj.buy_dex,
    sell_dex: obj.sell_dex,
    buy_price: obj.buy_price,
    sell_price: obj.sell_price,
    path: obj.path,
    start_token: obj.start_token,
    trade_amount_usd: parseFloat(obj.trade_amount_usd),
    gross_profit_usd: parseFloat(obj.gross_profit_usd),
    swap_fees_usd: parseFloat(obj.swap_fees_usd),
    gas_cost_usd: parseFloat(obj.gas_cost_usd),
    slippage_usd: parseFloat(obj.slippage_usd),
    net_profit_usd: parseFloat(obj.net_profit_usd),
    net_profit_percent: parseFloat(obj.net_profit_percent),
    is_profitable: obj.is_profitable,
    was_simulated: obj.was_simulated,
    gas_price_gwei: parseFloat(obj.gas_price_gwei),
    eth_price_usd: parseFloat(obj.eth_price_usd),
    block_number: obj.block_number,
    simulation_result: obj.simulation_result,
    metadata: obj.metadata,
    scan_id: obj.scan_id,
    timestamp: obj.createdAt,
    created_at: obj.createdAt,
    updated_at: obj.updatedAt
  };
};

// Create and export the model
const Opportunity = mongoose.model('Opportunity', opportunitySchema);

module.exports = {
  Opportunity,
  opportunitySchema
};