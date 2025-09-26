#!/usr/bin/env node

const { ethers } = require('ethers');
const chalk = require('chalk');
const Table = require('cli-table3');
require('dotenv').config();

const { PriceFetcher, BotError } = require('./priceFetcher');
const ArbitrageDetector = require('./arbitrageDetector');
const ProfitCalculator = require('./profitCalculator');
const TradeSimulator = require('./tradeSimulator');
const EnhancedTradeSimulator = require('./enhancedTradeSimulator');
const DatabaseFactory = require('./database/databaseFactory');
const { startServer } = require('./api/server');
const dexConfig = require('../config/dexConfig');
const tokenConfig = require('../config/tokenConfig');

class ArbitrageBot {
  constructor() {
    this.provider = null;
    this.fetcher = null;
    this.detector = null;
    this.calculator = null;
    this.simulator = null;
    this.enhancedSimulator = null;
    this.database = null;
    this.repository = null;
    this.apiServer = null;
    this.isRunning = false;
    this.stats = {
      totalScans: 0,
      opportunitiesFound: 0,
      profitableOpportunities: 0,
      totalPotentialProfit: 0,
      pricesFetched: 0,
      errorCount: 0,
      opportunitiesSaved: 0,
      databaseErrors: 0
    };
    
    // Multiple token pairs to monitor
    this.monitoredPairs = [
      { name: 'WETH-USDT', token0: 'WETH', token1: 'USDT', decimals: { token0: 18, token1: 6 } },
      { name: 'WETH-USDC', token0: 'WETH', token1: 'USDC', decimals: { token0: 18, token1: 6 } },
      { name: 'WETH-DAI', token0: 'WETH', token1: 'DAI', decimals: { token0: 18, token1: 18 } },
      { name: 'WETH-WBTC', token0: 'WETH', token1: 'WBTC', decimals: { token0: 18, token1: 8 } },
      { name: 'WBTC-USDT', token0: 'WBTC', token1: 'USDT', decimals: { token0: 8, token1: 6 } },
      { name: 'WBTC-USDC', token0: 'WBTC', token1: 'USDC', decimals: { token0: 8, token1: 6 } },
      { name: 'LINK-WETH', token0: 'LINK', token1: 'WETH', decimals: { token0: 18, token1: 18 } },
      { name: 'UNI-WETH', token0: 'UNI', token1: 'WETH', decimals: { token0: 18, token1: 18 } }
    ];
  }

  async initialize() {
    try {
      console.log(chalk.cyan.bold('\n🤖 DeFi Arbitrage Bot v1.0'));
      console.log(chalk.cyan.bold('================================\n'));

      // Initialize database first with fallback support
      console.log(chalk.yellow('💾 Initializing database...'));
      
      const preferredDbType = process.env.DB_TYPE || 'sqlite';
      let dbConfig = {
        type: preferredDbType,
        uri: process.env.MONGODB_URI,
        path: process.env.DB_PATH || './data/arbitrage.db',
        maxPoolSize: parseInt(process.env.MONGODB_MAX_POOL_SIZE) || 10,
        timeoutMs: parseInt(process.env.MONGODB_TIMEOUT_MS) || 5000
      };
      
      try {
        this.database = await DatabaseFactory.create(dbConfig);
        this.repository = this.database.repository;
        console.log(chalk.green(`✅ ${this.database.type.toUpperCase()} database connected`));
      } catch (error) {
        if (preferredDbType === 'mongodb') {
          console.warn(chalk.yellow('⚠️  MongoDB connection failed, falling back to SQLite'));
          console.warn(chalk.gray(`   Error: ${error.message}`));
          
          // Fallback to SQLite
          dbConfig = {
            type: 'sqlite',
            path: process.env.DB_PATH || './data/arbitrage.db'
          };
          
          this.database = await DatabaseFactory.create(dbConfig);
          this.repository = this.database.repository;
          console.log(chalk.green('✅ SQLite fallback database connected'));
        } else {
          throw error;
        }
      }
      
      // Show database stats
      const dbStats = this.database.getStats();
      if (dbStats) {
        if (this.database.type === 'mongodb') {
          console.log(chalk.gray(`   MongoDB: ${dbStats.database_name} (${dbStats.ready_state_text})`));
        } else {
          console.log(chalk.gray(`   SQLite: ${dbStats.total_records} records, ${dbStats.file_size_mb} MB`));
        }
      }

      // Start API server in background
      const apiPort = parseInt(process.env.API_PORT) || 3000;
      const apiHost = process.env.API_HOST || 'localhost';
      console.log(chalk.yellow('📡 Starting API server...'));
      this.apiServer = startServer(this.repository, apiPort, apiHost);

      if (!process.env.ETHEREUM_RPC_URL) {
        throw new Error('ETHEREUM_RPC_URL not found in environment variables');
      }

      this.provider = new ethers.JsonRpcProvider(process.env.ETHEREUM_RPC_URL);
      
      console.log(chalk.yellow('🔌 Connecting to Ethereum network...'));
      const network = await this.provider.getNetwork();
      const blockNumber = await this.provider.getBlockNumber();
      console.log(chalk.green(`✅ Connected to ${network.name} (Chain ID: ${network.chainId})`));
      console.log(chalk.gray(`   Current block: ${blockNumber.toLocaleString()}`));

      this.fetcher = new PriceFetcher(this.provider);
      this.detector = new ArbitrageDetector();
      this.calculator = new ProfitCalculator(
        parseInt(process.env.GAS_PRICE_GWEI) || 30,
        2000
      );
      this.simulator = new TradeSimulator();
      this.enhancedSimulator = new EnhancedTradeSimulator();

      const currentGasPrice = await this.provider.getFeeData();
      const gasPriceGwei = parseFloat(ethers.formatUnits(currentGasPrice.gasPrice, 'gwei'));
      this.calculator.updateGasPrice(gasPriceGwei);

      console.log(chalk.yellow(`⛽ Current gas price: ${gasPriceGwei.toFixed(1)} gwei`));
      console.log(chalk.yellow(`💰 Minimum profit threshold: $${process.env.MIN_PROFIT_USD || 10}`));
      console.log(chalk.yellow(`⏱️  Scan interval: ${(parseInt(process.env.SCAN_INTERVAL_MS) || 5000) / 1000}s`));
      console.log(chalk.yellow(`🎯 Monitoring ${this.monitoredPairs.length} token pairs`));
      
      // Show monitored pairs
      console.log(chalk.gray('\n📊 Monitored pairs:'));
      this.monitoredPairs.forEach(pair => {
        console.log(chalk.gray(`   • ${pair.name} (${pair.token0}/${pair.token1})`));
      });
      console.log('');

      return true;
    } catch (error) {
      console.error(chalk.red('❌ Initialization failed:'), error.message);
      return false;
    }
  }

  async fetchAllPairPrices() {
    const network = process.env.NETWORK || 'ETHEREUM';
    const dexes = dexConfig[network];
    const allPrices = {};

    console.log(chalk.blue(`[${new Date().toISOString()}] 📊 Fetching prices from multiple pairs...`));

    for (const pair of this.monitoredPairs) {
      try {
        if (dexes.UNISWAP_V2.pairs[pair.name] && dexes.SUSHISWAP.pairs[pair.name]) {
          const pairAddresses = {
            uniswap: dexes.UNISWAP_V2.pairs[pair.name],
            sushiswap: dexes.SUSHISWAP.pairs[pair.name]
          };

          const prices = await this.fetcher.getMultiDexPrices(pairAddresses, pair.decimals);
          
          if (prices.uniswap && prices.sushiswap) {
            allPrices[pair.name] = prices;
            this.stats.pricesFetched++;
            
            const priceDiff = Math.abs(prices.uniswap.price0in1 - prices.sushiswap.price0in1);
            const diffPercent = (priceDiff / Math.min(prices.uniswap.price0in1, prices.sushiswap.price0in1)) * 100;
            
            const colorCode = diffPercent > 0.1 ? chalk.yellow : 
                              diffPercent > 0.05 ? chalk.cyan : chalk.gray;
            const liquidityUni = prices.uniswap.reserve0 * prices.uniswap.price0in1 * 2;
            const liquiditySushi = prices.sushiswap.reserve0 * prices.sushiswap.price0in1 * 2;
            
            console.log(colorCode(`   📊 ${pair.name}:`));
            console.log(colorCode(`      🦄 Uniswap:  $${prices.uniswap.price0in1.toFixed(6)} (Liquidity: $${liquidityUni.toLocaleString()})`));
            console.log(colorCode(`      🍣 SushiSwap: $${prices.sushiswap.price0in1.toFixed(6)} (Liquidity: $${liquiditySushi.toLocaleString()})`));
            console.log(colorCode(`      📈 Spread:    ${diffPercent.toFixed(4)}% ${diffPercent > 0.1 ? '⚡ SIGNIFICANT!' : diffPercent > 0.05 ? '💡 Notable' : '😴 Small'}`));
          } else {
            console.log(chalk.red(`   ${pair.name}: ❌ Failed to fetch prices`));
          }
        }
      } catch (error) {
        console.log(chalk.red(`   ${pair.name}: ❌ Error - ${error.message}`));
        this.stats.errorCount++;
      }
    }

    return allPrices;
  }

  async saveOpportunityToDatabase(opportunity, profitCalculation, simulation, tradeAmount, scanId) {
    try {
      // Get current blockchain data
      const blockNumber = await this.provider.getBlockNumber();
      const currentGasPrice = await this.provider.getFeeData();
      const gasPriceGwei = parseFloat(ethers.formatUnits(currentGasPrice.gasPrice, 'gwei'));
      
      // Prepare opportunity data for database
      const opportunityData = {
        type: opportunity.type,
        pair_name: opportunity.pairName || null,
        buy_dex: opportunity.buyDex || null,
        sell_dex: opportunity.sellDex || null,
        buy_price: opportunity.buyPrice || null,
        sell_price: opportunity.sellPrice || null,
        path: opportunity.path || null,
        start_token: opportunity.startToken || null,
        trade_amount_usd: tradeAmount,
        gross_profit_usd: profitCalculation.grossProfitUSD || 0,
        swap_fees_usd: profitCalculation.swapFeesUSD || 0,
        gas_cost_usd: profitCalculation.gasCostUSD || 0,
        slippage_usd: profitCalculation.slippageUSD || 0,
        net_profit_usd: profitCalculation.netProfitUSD || 0,
        net_profit_percent: profitCalculation.netProfitPercent || 0,
        is_profitable: profitCalculation.netProfitUSD > 0,
        was_simulated: false, // Will be updated if enhanced simulation runs
        gas_price_gwei: gasPriceGwei,
        eth_price_usd: 3900, // Could be dynamic from price feed
        block_number: blockNumber,
        simulation_result: simulation || null,
        metadata: {
          scan_interval_ms: parseInt(process.env.SCAN_INTERVAL_MS) || 4000,
          min_profit_threshold: parseFloat(process.env.MIN_PROFIT_USD) || 1,
          dex_names: opportunity.dexNames || null,
          price_data: {
            uniswap_liquidity: opportunity.buyDexData?.reserve0 || null,
            sushiswap_liquidity: opportunity.sellDexData?.reserve0 || null
          }
        },
        scan_id: scanId
      };

      // Save to database
      const id = await this.repository.create(opportunityData);
      this.stats.opportunitiesSaved++;
      
      if (process.env.DB_LOG_QUERIES === 'true' || profitCalculation.netProfitUSD > 0) {
        console.log(chalk.blue(`💾 Saved opportunity #${id} to database (${opportunity.type}, $${profitCalculation.netProfitUSD.toFixed(2)})`));
      }

      return id;
    } catch (error) {
      this.stats.databaseErrors++;
      console.error(chalk.red('❌ Failed to save opportunity to database:'), error.message);
      return null;
    }
  }

  async updateOpportunityWithSimulation(opportunityId, simulationResult) {
    try {
      if (!opportunityId) return false;
      
      const success = await this.repository.update(opportunityId, {
        was_simulated: true,
        simulation_result: simulationResult
      });
      
      if (success && process.env.DB_LOG_QUERIES === 'true') {
        console.log(chalk.gray(`🎬 Updated opportunity #${opportunityId} with simulation result`));
      }
      
      return success;
    } catch (error) {
      console.error(chalk.red('❌ Failed to update opportunity with simulation:'), error.message);
      return false;
    }
  }

  async fetchTriangularPrices() {
    const network = process.env.NETWORK || 'ETHEREUM';
    const dex = dexConfig[network].UNISWAP_V2;
    
    const pools = {};
    const pairs = [
      { key: 'WETH-USDT', address: dex.pairs['WETH-USDT'], decimals: { token0: 18, token1: 6 } },
      { key: 'WETH-DAI', address: dex.pairs['WETH-DAI'], decimals: { token0: 18, token1: 18 } },
      { key: 'WETH-USDC', address: dex.pairs['WETH-USDC'], decimals: { token0: 18, token1: 6 } },
      { key: 'WETH-WBTC', address: dex.pairs['WETH-WBTC'], decimals: { token0: 18, token1: 8 } },
      { key: 'USDT-DAI', address: dex.pairs['USDT-DAI'], decimals: { token0: 6, token1: 18 } },
      { key: 'USDT-USDC', address: dex.pairs['USDT-USDC'], decimals: { token0: 6, token1: 6 } },
      { key: 'USDC-DAI', address: dex.pairs['USDC-DAI'], decimals: { token0: 6, token1: 18 } },
      { key: 'WBTC-USDT', address: dex.pairs['WBTC-USDT'], decimals: { token0: 8, token1: 6 } },
      { key: 'WBTC-USDC', address: dex.pairs['WBTC-USDC'], decimals: { token0: 8, token1: 6 } },
      { key: 'LINK-WETH', address: dex.pairs['LINK-WETH'], decimals: { token0: 18, token1: 18 } }
    ];

    console.log(chalk.blue(`   🔺 Fetching triangular pools...`));

    for (const pair of pairs) {
      try {
        const price = await this.fetcher.getPairPrice(pair.address, pair.decimals);
        pools[pair.key] = price;
        
        const liquidityUSD = price.reserve0 * price.price0in1 * 2;
        const colorCode = liquidityUSD > 100000 ? chalk.green : liquidityUSD > 10000 ? chalk.yellow : chalk.red;
        console.log(colorCode(`   ${pair.key}: Rate ${price.price0in1.toFixed(6)} | Liquidity $${liquidityUSD.toLocaleString()}`));
      } catch (error) {
        console.log(chalk.red(`   ${pair.key}: ❌ ${error.message.slice(0, 50)}...`));
      }
    }

    return pools;
  }

  displayOpportunity(opportunity, profitCalculation, simulation) {
    const table = new Table({
      head: [chalk.cyan.bold('Metric'), chalk.cyan.bold('Value')],
      colWidths: [25, 40],
      style: { 
        head: [], 
        border: ['gray'],
        compact: false
      }
    });

    if (opportunity.type === 'DEX_TO_DEX') {
      table.push(
        ['Type', chalk.white('DEX-to-DEX Arbitrage')],
        ['Pair', chalk.white(opportunity.pairName || 'Unknown')],
        ['Buy DEX', chalk.white(opportunity.buyDex)],
        ['Sell DEX', chalk.white(opportunity.sellDex)],
        ['Buy Price', chalk.white(`$${opportunity.buyPrice.toFixed(6)}`)],
        ['Sell Price', chalk.white(`$${opportunity.sellPrice.toFixed(6)}`)],
        ['Gross Profit %', chalk.yellow(`${opportunity.profitPercent.toFixed(4)}%`)],
        ['Gross Profit $', chalk.yellow(`$${profitCalculation.grossProfitUSD}`)],
        ['Swap Fees', chalk.red(`-$${profitCalculation.swapFeesUSD}`)],
        ['Gas Cost', chalk.red(`-$${profitCalculation.gasCostUSD}`)],
        ['Slippage', chalk.red(`-$${profitCalculation.slippageUSD}`)],
        ['Net Profit', profitCalculation.netProfitUSD > 0 ? 
          chalk.green.bold(`+$${profitCalculation.netProfitUSD}`) : 
          chalk.red.bold(`-$${Math.abs(profitCalculation.netProfitUSD)}`)]
      );
    } else {
      table.push(
        ['Type', chalk.white('Triangular Arbitrage')],
        ['Path', chalk.white(opportunity.path.join(' → '))],
        ['Start Amount', chalk.white(`${opportunity.startAmount.toFixed(4)} ${opportunity.startToken}`)],
        ['Final Amount', chalk.white(`${opportunity.finalAmount.toFixed(4)} ${opportunity.startToken}`)],
        ['Gross Profit %', chalk.yellow(`${opportunity.profitPercent.toFixed(4)}%`)],
        ['Gross Profit $', chalk.yellow(`$${profitCalculation.grossProfitUSD}`)],
        ['Swap Fees (3x)', chalk.red(`-$${profitCalculation.swapFeesUSD}`)],
        ['Gas Cost', chalk.red(`-$${profitCalculation.gasCostUSD}`)],
        ['Slippage', chalk.red(`-$${profitCalculation.slippageUSD}`)],
        ['Net Profit', profitCalculation.netProfitUSD > 0 ? 
          chalk.green.bold(`+$${profitCalculation.netProfitUSD}`) : 
          chalk.red.bold(`-$${Math.abs(profitCalculation.netProfitUSD)}`)]
      );
    }

    const isProfitable = profitCalculation.netProfitUSD > 0;
    const profitEmoji = isProfitable ? '💰' : '📊';
    const statusColor = isProfitable ? chalk.green : chalk.yellow;

    console.log(`\n${profitEmoji} ${statusColor.bold('ARBITRAGE OPPORTUNITY DETECTED!')}`);
    console.log(table.toString());

    if (isProfitable) {
      this.simulator.displaySimulation(simulation);
      console.log(chalk.green.bold('🚀 WOULD EXECUTE IN LIVE MODE!'));
    } else {
      console.log(chalk.gray('💡 Opportunity exists but not profitable after fees'));
    }
  }

  displayDetailedStats() {
    const stats = this.stats;
    const successRate = stats.totalScans > 0 ? (stats.opportunitiesFound / stats.totalScans * 100) : 0;
    const profitRate = stats.opportunitiesFound > 0 ? (stats.profitableOpportunities / stats.opportunitiesFound * 100) : 0;
    const avgPricesPerScan = stats.totalScans > 0 ? (stats.pricesFetched / stats.totalScans) : 0;

    console.log(chalk.cyan('\n📊 DETAILED SESSION STATISTICS'));
    console.log(chalk.cyan('═'.repeat(40)));
    console.log(chalk.white(`Scans Completed: ${stats.totalScans}`));
    console.log(chalk.white(`Prices Fetched: ${stats.pricesFetched}`));
    console.log(chalk.white(`Avg Prices/Scan: ${avgPricesPerScan.toFixed(1)}`));
    console.log(chalk.white(`Opportunities Found: ${stats.opportunitiesFound} (${successRate.toFixed(1)}%)`));
    console.log(chalk.white(`Profitable Opportunities: ${stats.profitableOpportunities} (${profitRate.toFixed(1)}%)`));
    console.log(chalk.white(`Total Potential Profit: $${stats.totalPotentialProfit.toFixed(2)}`));
    console.log(chalk.white(`Database Saves: ${stats.opportunitiesSaved} (Errors: ${stats.databaseErrors})`));
    console.log(chalk.white(`Network Errors: ${stats.errorCount}`));
    
    const currentTime = new Date().toLocaleString();
    console.log(chalk.gray(`Last Update: ${currentTime}`));
    console.log(chalk.cyan('═'.repeat(40)));
  }

  async scanForOpportunities() {
    try {
      this.stats.totalScans++;
      const timestamp = new Date().toISOString();
      const scanId = `scan_${this.stats.totalScans}_${Date.now()}`;
      
      console.log(chalk.blue(`\n[${timestamp}] 🔍 Scanning for opportunities... (Scan #${this.stats.totalScans})`));

      const enableDexToDex = process.env.ENABLE_DEX_TO_DEX !== 'false';
      const enableTriangular = process.env.ENABLE_TRIANGULAR !== 'false';
      const minProfitUSD = parseFloat(process.env.MIN_PROFIT_USD) || 10;
      const tradeAmount = 10000;

      let foundOpportunity = false;

      // DEX-to-DEX arbitrage for multiple pairs
      if (enableDexToDex) {
        console.log(chalk.yellow('   🔄 Checking DEX-to-DEX opportunities...'));
        const allPrices = await this.fetchAllPairPrices();

        for (const [pairName, prices] of Object.entries(allPrices)) {
          if (prices.uniswap && prices.sushiswap) {
            const opportunities = this.detector.detectDexToDex(
              prices.uniswap, 
              prices.sushiswap, 
              parseFloat(process.env.MIN_PROFIT_PERCENT) || 0.1,
              { dex1: 'Uniswap V2', dex2: 'SushiSwap' }
            );

            for (const opp of opportunities) {
              this.stats.opportunitiesFound++;
              opp.pairName = pairName; // Add pair name for display
              
              const profitCalc = this.calculator.calculateNetProfit(opp, tradeAmount);
              const simulation = this.simulator.simulateDexToDex(opp, tradeAmount);

              // Save opportunity to database (all opportunities, not just profitable ones)
              const opportunityId = await this.saveOpportunityToDatabase(opp, profitCalc, simulation, tradeAmount, scanId);

              if (profitCalc.netProfitUSD >= minProfitUSD) {
                this.stats.profitableOpportunities++;
                this.stats.totalPotentialProfit += profitCalc.netProfitUSD;
                foundOpportunity = true;
                
                // Run enhanced simulation for profitable trades
                console.log(chalk.magenta.bold('\n🎯 PROFITABLE OPPORTUNITY DETECTED - Running Enhanced Simulation...'));
                const gasPriceGwei = parseFloat(ethers.formatUnits((await this.provider.getFeeData()).gasPrice, 'gwei'));
                const enhancedSimResult = await this.enhancedSimulator.simulateFullTradeExecution(opp, tradeAmount, gasPriceGwei);
                
                // Update database record with simulation result
                if (opportunityId && enhancedSimResult) {
                  await this.updateOpportunityWithSimulation(opportunityId, enhancedSimResult);
                }
              }

              // Show all opportunities, not just profitable ones
              this.displayOpportunity(opp, profitCalc, simulation);
            }
          }
        }
      }

      // Triangular arbitrage
      if (enableTriangular) {
        console.log(chalk.yellow('   🔺 Checking triangular opportunities...'));
        const pools = await this.fetchTriangularPrices();
        
        if (Object.keys(pools).length >= 3) {
          const opportunities = this.detector.detectTriangular(pools, 'WETH', 1.0);

          for (const opp of opportunities) {
            this.stats.opportunitiesFound++;
            const ethPrice = pools['WETH-USDT']?.price0in1 || 3900;
            const tradeValueUSD = opp.startAmount * ethPrice;
            const profitCalc = this.calculator.calculateNetProfit(opp, tradeValueUSD);
            const simulation = this.simulator.simulateTriangular(opp);

            // Save triangular opportunity to database
            const opportunityId = await this.saveOpportunityToDatabase(opp, profitCalc, simulation, tradeValueUSD, scanId);

            if (profitCalc.netProfitUSD >= minProfitUSD) {
              this.stats.profitableOpportunities++;
              this.stats.totalPotentialProfit += profitCalc.netProfitUSD;
              foundOpportunity = true;
              
              // Run enhanced simulation for profitable triangular trades
              console.log(chalk.magenta.bold('\n🎯 PROFITABLE TRIANGULAR OPPORTUNITY - Running Enhanced Simulation...'));
              const gasPriceGwei = parseFloat(ethers.formatUnits((await this.provider.getFeeData()).gasPrice, 'gwei'));
              const enhancedSimResult = await this.enhancedSimulator.simulateFullTradeExecution(opp, tradeValueUSD, gasPriceGwei);
              
              // Update database record with simulation result
              if (opportunityId && enhancedSimResult) {
                await this.updateOpportunityWithSimulation(opportunityId, enhancedSimResult);
              }
            }

            this.displayOpportunity(opp, profitCalc, simulation);
          }
        } else {
          console.log(chalk.yellow('   ⚠️  Insufficient triangular pool data'));
        }
      }

      if (!foundOpportunity) {
        console.log(chalk.gray('   💤 No profitable opportunities found this scan'));
        
        // Show best non-profitable opportunity if any were found
        if (this.stats.opportunitiesFound > 0) {
          console.log(chalk.gray('   📈 Market conditions: Spread too small for profitability'));
        }
      }

      // Show detailed stats every 5 scans
      if (this.stats.totalScans % 5 === 0) {
        this.displayDetailedStats();
        
        // Show enhanced simulation statistics
        if (this.enhancedSimulator.getSimulationStats().total > 0) {
          this.enhancedSimulator.displaySimulationStats();
        }
        
        // Show database statistics
        if (this.repository) {
          const dbStats = await this.repository.getStats();
          if (dbStats && dbStats.total_opportunities > 0) {
            console.log(chalk.cyan.bold('\n📊 DATABASE STATISTICS'));
            console.log(chalk.cyan('═'.repeat(25)));
            console.log(chalk.white(`Total Records: ${dbStats.total_opportunities}`));
            console.log(chalk.white(`Profitable: ${dbStats.profitable_count} (${dbStats.profit_rate}%)`));
            console.log(chalk.white(`Total Net Profit: $${dbStats.total_net_profit?.toFixed(2) || '0.00'}`));
            console.log(chalk.white(`Avg Profit: $${dbStats.avg_net_profit?.toFixed(2) || '0.00'}`));
            console.log(chalk.white(`DEX-to-DEX: ${dbStats.dex_to_dex_count}, Triangular: ${dbStats.triangular_count}`));
            if (dbStats.best_opportunity) {
              console.log(chalk.green(`Best: $${dbStats.best_opportunity.net_profit_usd?.toFixed(2)} (#${dbStats.best_opportunity.id})`));
            }
            console.log(chalk.cyan('═'.repeat(25)));
          }
        }
      }

    } catch (error) {
      this.stats.errorCount++;
      if (error.type === 'INSUFFICIENT_LIQUIDITY') {
        console.warn(chalk.yellow('⚠️  Low liquidity detected, skipping'));
      } else {
        console.error(chalk.red(`❌ Scan error: ${error.message}`));
        console.log(chalk.gray('   Continuing with next scan...'));
      }
    }
  }

  async start() {
    const initialized = await this.initialize();
    if (!initialized) {
      process.exit(1);
    }

    this.isRunning = true;
    const scanInterval = parseInt(process.env.SCAN_INTERVAL_MS) || 3000;

    console.log(chalk.green.bold('🚀 Bot started! Press Ctrl+C to stop\n'));
    console.log(chalk.gray('💡 The bot will show detailed logs for all price checks and opportunities'));
    console.log(chalk.gray('💡 Even small non-profitable spreads will be displayed for transparency\n'));

    process.on('SIGINT', async () => {
      console.log(chalk.yellow('\n\n🛑 Shutting down bot...'));
      this.displayDetailedStats();
      
      // Close API server
      if (this.apiServer) {
        console.log(chalk.yellow('📡 Stopping API server...'));
        this.apiServer.close(() => {
          console.log(chalk.green('✅ API server stopped'));
        });
      }
      
      // Close database connection
      if (this.database) {
        await this.database.close();
      }
      
      console.log(chalk.cyan('👋 Bot stopped gracefully\n'));
      process.exit(0);
    });

    while (this.isRunning) {
      await this.scanForOpportunities();
      await new Promise(resolve => setTimeout(resolve, scanInterval));
    }
  }
}

async function main() {
  const bot = new ArbitrageBot();
  await bot.start();
}

if (require.main === module) {
  main().catch(error => {
    console.error(chalk.red('💥 Fatal error:'), error);
    process.exit(1);
  });
}

module.exports = ArbitrageBot;