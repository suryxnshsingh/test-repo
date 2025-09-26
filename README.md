# 🤖 DeFi Arbitrage Bot

A professional command-line tool for detecting and simulating arbitrage opportunities across decentralized exchanges (DEXs) with support for both DEX-to-DEX and triangular arbitrage strategies.

![Bot Demo](https://img.shields.io/badge/Node.js-v18+-green) ![License](https://img.shields.io/badge/license-MIT-blue) ![Status](https://img.shields.io/badge/status-simulation%20only-yellow)

## 🌟 Features

- ✅ **Real-time price monitoring** from Uniswap V2 & SushiSwap
- ✅ **DEX-to-DEX arbitrage** detection across multiple exchanges  
- ✅ **Triangular arbitrage** within single DEX (A→B→C→A cycles)
- ✅ **Advanced profit calculation** including swap fees, gas costs & slippage
- ✅ **Trade simulation** with detailed execution steps (no real trades)
- ✅ **Terminal-based interface** with color-coded output and live statistics
- ✅ **REST API server** with comprehensive endpoints for data access
- ✅ **MongoDB/SQLite support** with automatic fallback and data persistence
- ✅ **Comprehensive testing** with Jest test suite
- ✅ **Risk management** with liquidity and slippage validation

## 🚀 Quick Start

```bash
# 1. Clone repository
git clone https://github.com/yourusername/defi-arbitrage-bot.git
cd defi-arbitrage-bot

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env with your RPC URL (see Configuration section)

# 4. Run the bot
npm start
```

## ⚙️ Configuration

Create a `.env` file based on `.env.example`:

```bash
# Required: Your Ethereum RPC endpoint
ETHEREUM_RPC_URL=https://mainnet.infura.io/v3/YOUR_INFURA_KEY

# Bot Settings
MIN_PROFIT_USD=10              # Minimum profit to execute
GAS_PRICE_GWEI=30             # Gas price estimate  
SCAN_INTERVAL_MS=5000         # Check frequency (5 seconds)
MAX_TRADE_AMOUNT_USD=50000    # Maximum trade size

# Strategy Settings
ENABLE_DEX_TO_DEX=true        # Enable DEX-to-DEX arbitrage
ENABLE_TRIANGULAR=true        # Enable triangular arbitrage
MIN_PROFIT_PERCENT=0.5        # Minimum profit percentage threshold

# Risk Management
MAX_SLIPPAGE_PERCENT=2        # Maximum acceptable slippage
MIN_LIQUIDITY_USD=100000      # Minimum pool liquidity required

# Database Configuration
DB_TYPE=sqlite                # Database type: sqlite or mongodb
DB_PATH=./data/arbitrage.db   # SQLite database path
MONGODB_URI=mongodb://...     # MongoDB connection string

# API Server
API_PORT=3000                 # REST API server port
API_HOST=localhost            # API server host
```

### Getting an RPC URL

- **Infura**: Sign up at [infura.io](https://infura.io) (free tier available)
- **Alchemy**: Sign up at [alchemy.com](https://alchemy.com) (free tier available)
- **Public RPCs**: Use `https://eth.llamarpc.com` for testing (rate limited)

## 🎯 How It Works

### 1. Price Monitoring
```javascript
// Fetches reserves from liquidity pools
const reserves = await pairContract.getReserves()
const price = reserve1 / reserve0  // Using x*y=k formula
```

### 2. DEX-to-DEX Arbitrage
- Compares token prices across Uniswap vs SushiSwap
- Identifies opportunities where price difference > fees
- Example: Buy ETH on Uniswap ($2000) → Sell on SushiSwap ($2020)

### 3. Triangular Arbitrage  
- Finds circular trading paths within single DEX
- Example: ETH → USDT → DAI → ETH
- Exploits price inefficiencies between token pairs

### 4. Profit Calculation
```
Net Profit = Gross Profit - Swap Fees - Gas Costs - Slippage
```
- **Swap Fees**: 0.3% per swap (0.6% for DEX-to-DEX, 0.9% for triangular)
- **Gas Costs**: Dynamic based on current gas price & transaction complexity
- **Slippage**: 1% safety margin for price impact

## 📊 Example Output

```
🤖 DeFi Arbitrage Bot v1.0
================================

✅ Connected to homestead (Chain ID: 1)
⛽ Current gas price: 25.3 gwei
💰 Minimum profit threshold: $10
⏱️  Scan interval: 5s

💰 PROFITABLE OPPORTUNITY FOUND!

┌─────────────────────────┬─────────────────────────────────┐
│ Metric                  │ Value                           │
├─────────────────────────┼─────────────────────────────────┤
│ Type                    │ DEX-to-DEX Arbitrage          │
│ Buy DEX                 │ Uniswap                        │
│ Sell DEX                │ SushiSwap                      │
│ Buy Price               │ $2000.00                       │
│ Sell Price              │ $2020.00                       │
│ Gross Profit %          │ 1.000%                         │
│ Gross Profit $          │ $100.00                        │
│ Swap Fees               │ -$60.00                        │
│ Gas Cost                │ -$15.20                        │
│ Slippage                │ -$100.00                       │
│ Net Profit              │ +$24.80                        │
└─────────────────────────┴─────────────────────────────────┘

📊 TRADE SIMULATION
══════════════════════════════════════════════════
Type: DEX_TO_DEX
Route: Uniswap → SushiSwap
Initial: $10,000
Final: $10,024.80
Profit: +$24.80 (0.25%)

Execution Steps:
  1. Buy 4.9850 WETH on Uniswap for $10,000
  2. Sell 4.9850 WETH on SushiSwap for $10,024.80
```

## 🔌 REST API Endpoints

The bot includes a comprehensive REST API for accessing arbitrage data and statistics.

### 🚀 API Quick Start

```bash
# Start the bot (API runs on port 3000 by default)
npm start

# Test the API
curl http://localhost:3000/health
```

### 📋 Complete API Reference

#### **🏥 Health & Info**
- `GET /health` - API health check and database status
- `GET /api` - Complete API documentation

#### **📊 Opportunities Endpoints**
- `GET /api/opportunities` - List all opportunities with filtering & pagination
- `GET /api/opportunities/{id}` - Get specific opportunity by ID
- `GET /api/opportunities/latest` - Get latest opportunities
- `GET /api/opportunities/top` - Get top profitable opportunities  
- `GET /api/opportunities/profitable` - Filter only profitable opportunities
- `GET /api/opportunities/by-pair/{pairName}` - Get opportunities by trading pair
- `GET /api/opportunities/by-scan/{scanId}` - Get opportunities from specific scan
- `GET /api/opportunities/count` - Count opportunities with filters
- `GET /api/opportunities/search` - Advanced search with multiple filters

#### **📈 Statistics Endpoints**
- `GET /api/stats` - Complete statistics overview
- `GET /api/stats/summary` - Quick dashboard summary
- `GET /api/stats/by-date` - Statistics filtered by date range
- `GET /api/stats/by-type` - Statistics grouped by opportunity type
- `GET /api/stats/pairs` - Trading pair performance analysis
- `GET /api/stats/performance` - Overall bot performance metrics
- `GET /api/stats/trends` - Time-based trends analysis

### 🎯 Example API Calls

```bash
# Get system health
curl "http://localhost:3000/health"

# Get latest 5 opportunities
curl "http://localhost:3000/api/opportunities/latest?limit=5"

# Get only profitable opportunities
curl "http://localhost:3000/api/opportunities?profitable=true&limit=10"

# Get statistics summary
curl "http://localhost:3000/api/stats/summary"

# Get opportunities for WETH-USDT pair
curl "http://localhost:3000/api/opportunities/by-pair/WETH-USDT"

# Search high-value opportunities
curl "http://localhost:3000/api/opportunities/search?min_profit=50&profitable=true"

# Get today's statistics
curl "http://localhost:3000/api/stats/by-date?start_date=2025-09-26&end_date=2025-09-26"
```

### 📝 API Response Format

All API responses follow this consistent format:

```json
{
  "success": true,
  "data": { /* response data */ },
  "timestamp": "2025-09-26T18:00:00.000Z",
  "pagination": { /* pagination info (if applicable) */ },
  "meta": {
    "endpoint": "/api/endpoint",
    "version": "1.0",
    "request_params": { /* query parameters */ }
  }
}
```

### 🔍 Query Parameters

Most endpoints support these query parameters:

- **Pagination**: `limit` (1-100), `offset` (skip records)
- **Filtering**: `type`, `profitable`, `pair_name`, `start_date`, `end_date`
- **Sorting**: `order_by`, `order_dir` (ASC/DESC)
- **Time**: `timeframe` (hour/day/week/month/all)

### 📊 Sample Response

```json
{
  "success": true,
  "data": [
    {
      "id": "64f1234567890abcdef12345",
      "type": "DEX_TO_DEX",
      "pair_name": "WETH-USDT",
      "buy_dex": "Uniswap V2",
      "sell_dex": "SushiSwap", 
      "buy_price": 2000.50,
      "sell_price": 2020.75,
      "net_profit_usd": 15.25,
      "is_profitable": true,
      "timestamp": "2025-09-26T18:00:00.000Z"
    }
  ],
  "pagination": {
    "total": 150,
    "limit": 10,
    "has_next": true
  }
}
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Run specific test file
npm test profitCalculator.test.js

# Run tests in watch mode
npm test -- --watch

# Run integration tests only
npm test integration.test.js
```

### Test Coverage
- **Unit Tests**: ProfitCalculator, ArbitrageDetector, TradeSimulator
- **Integration Tests**: End-to-end arbitrage detection and simulation
- **Edge Cases**: Error handling, invalid data, extreme market conditions

## 🏗️ Architecture

```
┌─────────────────┐
│   CLI App       │ (Terminal interface & orchestration)
└─────────┬───────┘
          │
          ▼
┌─────────────────┐     ┌─────────────────┐
│  Price Fetcher  │────▶│ REST API Server │ (Port 3000)
└─────────┬───────┘     └─────────┬───────┘
          │                       │
          ▼                       ▼
┌─────────────────┐     ┌─────────────────┐
│Arbitrage Detector│     │   Database      │ (MongoDB/SQLite)
└─────────┬───────┘     │   - Opportunities│
          │             │   - Statistics   │
          ▼             │   - Scan History │
┌─────────────────┐     └─────────────────┘
│Profit Calculator│               │
└─────────┬───────┘               │
          │                       │
          ▼                       │
┌─────────────────┐               │
│Trade Simulator  │───────────────┘
└─────────────────┘
```

### Key Components

- **CLI App**: Terminal interface with real-time monitoring
- **Price Fetcher**: Reads DEX smart contracts via RPC
- **Arbitrage Detector**: Identifies profitable opportunities
- **Profit Calculator**: Calculates net profit after all fees
- **Trade Simulator**: Simulates execution steps (no real trades)
- **REST API Server**: Provides data access via HTTP endpoints
- **Database Layer**: Persistent storage with MongoDB/SQLite support

## 📁 Project Structure

```
defi-arbitrage-bot/
├── src/
│   ├── index.js                    # Main bot orchestrator
│   ├── priceFetcher.js             # DEX price monitoring
│   ├── arbitrageDetector.js        # Opportunity detection
│   ├── profitCalculator.js         # Net profit calculations
│   ├── tradeSimulator.js           # Trade simulation
│   ├── enhancedTradeSimulator.js   # Advanced trade simulation
│   ├── database/
│   │   ├── databaseFactory.js      # Database factory (MongoDB/SQLite)
│   │   ├── db.js                   # SQLite database manager
│   │   ├── opportunityRepository.js # SQLite repository
│   │   ├── mongoConnectionManager.js # MongoDB connection
│   │   ├── mongoSchema.js          # MongoDB schema definitions
│   │   └── mongoOpportunityRepository.js # MongoDB repository
│   └── api/
│       ├── server.js               # Express.js API server
│       ├── routes/
│       │   ├── opportunities.js    # Opportunity endpoints
│       │   └── stats.js           # Statistics endpoints
│       ├── middleware/
│       │   ├── errorHandler.js     # Error handling middleware
│       │   └── validator.js       # Request validation
│       └── utils/
│           └── responseFormatter.js # API response formatting
├── config/
│   ├── dexConfig.js                # DEX addresses & settings
│   └── tokenConfig.js              # Token addresses & metadata
├── data/                           # Database storage (SQLite)
├── tests/                          # Jest test files
├── logs/                           # Bot execution logs
├── .env.example                    # Environment template
├── .env                           # Environment variables (gitignored)
├── .gitignore                     # Git ignore rules
└── README.md
```

## 📈 Supported DEXs & Tokens

### DEXs
- **Uniswap V2** (Ethereum mainnet)
- **SushiSwap** (Ethereum mainnet)
- *Coming Soon*: Pancakeswap (BSC), QuickSwap (Polygon)

### Tokens
- **WETH** (Wrapped Ether)
- **USDT** (Tether USD)  
- **USDC** (USD Coin)
- **DAI** (Dai Stablecoin)
- *Easily extensible* via `config/tokenConfig.js`

## 🗄️ Database Features

### **Dual Database Support**
- **MongoDB**: Production-ready with advanced querying and analytics
- **SQLite**: Local development with file-based storage
- **Automatic Fallback**: Falls back to SQLite if MongoDB unavailable

### **Data Persistence**
- **Opportunity Storage**: All arbitrage opportunities saved with metadata
- **Statistical Analytics**: Comprehensive profit/loss tracking
- **Performance Metrics**: Bot efficiency and success rate analysis
- **Historical Trends**: Time-based analysis of market opportunities

### **Database Configuration**
```bash
# Use MongoDB (recommended for production)
DB_TYPE=mongodb
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/database

# Use SQLite (good for development)
DB_TYPE=sqlite
DB_PATH=./data/arbitrage.db
```

## 🔧 Advanced Usage

### Custom Token Pairs
Add new pairs to `config/dexConfig.js`:
```javascript
UNISWAP_V2: {
  pairs: {
    'WETH-USDT': '0x0d4a11d5EEaaC28EC3F61d100daF4d40471f1852',
    'YOUR-TOKEN': '0x...'  // Add here
  }
}
```

### Gas Price Optimization
```bash
# Monitor gas prices and adjust dynamically
GAS_PRICE_GWEI=auto  # Uses eth_gasPrice RPC call
```

### Multiple Networks
```bash
# Switch to Polygon
NETWORK=POLYGON
POLYGON_RPC_URL=https://polygon-rpc.com
```

### 📮 Postman Testing

**Import Collection**: Use the provided endpoints to create a Postman collection

**Quick Test Endpoints**:
1. Health Check: `GET http://localhost:3000/health`
2. API Documentation: `GET http://localhost:3000/api`
3. Latest Opportunities: `GET http://localhost:3000/api/opportunities/latest`
4. Statistics Summary: `GET http://localhost:3000/api/stats/summary`

**Working Endpoints** (Ready to test):
- ✅ `/health` - System health and database status
- ✅ `/api` - Complete API documentation
- ✅ `/api/opportunities` - List all opportunities
- ✅ `/api/stats` - Complete statistics
- ✅ `/api/stats/summary` - Dashboard summary
- ✅ `/api/stats/by-date` - Date-filtered statistics
- ✅ `/api/stats/trends` - Trends analysis

## ⚠️ Disclaimers & Risk Warnings

> **🚨 EDUCATIONAL PURPOSES ONLY**
> 
> This bot performs **SIMULATION ONLY** - no real trades are executed. Real arbitrage trading carries significant risks:

- **💸 Financial Loss**: Market volatility can cause rapid losses
- **⛽ Gas Costs**: Failed transactions still consume gas fees  
- **🏃 MEV Competition**: Bots compete for same opportunities
- **📉 Impermanent Loss**: Liquidity providing has additional risks
- **🔒 Smart Contract Risk**: DEX contracts may have bugs or exploits

### Before Live Trading
- [ ] Thoroughly test on testnets
- [ ] Start with small amounts
- [ ] Implement proper risk management
- [ ] Consider MEV protection (private mempools)
- [ ] Have emergency stop mechanisms

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Add tests for new functionality
4. Ensure all tests pass (`npm test`)
5. Commit changes (`git commit -m 'Add amazing feature'`)
6. Push to branch (`git push origin feature/amazing-feature`)
7. Open a Pull Request

## 📚 Learn More

- [Uniswap V2 Whitepaper](https://uniswap.org/whitepaper.pdf)
- [Automated Market Makers](https://ethereum.org/en/defi/#dexs)
- [MEV & Arbitrage](https://ethereum.org/en/developers/docs/mev/)
- [DeFi Risks](https://academy.binance.com/en/articles/impermanent-loss-explained)

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details.

---

**⭐ Star this repo if you found it helpful!**

*Built with ❤️ for the DeFi community*