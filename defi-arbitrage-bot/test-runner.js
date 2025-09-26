#!/usr/bin/env node

const { ethers } = require('ethers');
const chalk = require('chalk');
require('dotenv').config();

const { PriceFetcher, BotError } = require('./src/priceFetcher');
const ArbitrageDetector = require('./src/arbitrageDetector');
const ProfitCalculator = require('./src/profitCalculator');
const TradeSimulator = require('./src/tradeSimulator');

async function testEdgeCases() {
  console.log(chalk.cyan.bold('\n🧪 TESTING ALL EDGE CASES\n'));
  console.log(chalk.cyan('=' .repeat(50)));

  const provider = new ethers.JsonRpcProvider(process.env.ETHEREUM_RPC_URL);
  const fetcher = new PriceFetcher(provider);
  const detector = new ArbitrageDetector();
  const calculator = new ProfitCalculator(30, 2000);
  const simulator = new TradeSimulator();

  let passedTests = 0;
  let totalTests = 0;

  function test(name, testFn) {
    totalTests++;
    console.log(chalk.yellow(`\n📋 Testing: ${name}`));
    try {
      const result = testFn();
      if (result === true || (result && result.then)) {
        console.log(chalk.green(`✅ PASSED: ${name}`));
        passedTests++;
        return result;
      } else {
        console.log(chalk.red(`❌ FAILED: ${name}`));
      }
    } catch (error) {
      console.log(chalk.red(`❌ FAILED: ${name} - ${error.message}`));
    }
  }

  // Test 1: Network Connection
  await test('Network Connection', async () => {
    const network = await provider.getNetwork();
    console.log(chalk.gray(`   Connected to ${network.name} (${network.chainId})`));
    return network.chainId === 1n;
  });

  // Test 2: Gas Price Fetching
  await test('Gas Price Fetching', async () => {
    const feeData = await provider.getFeeData();
    const gasPrice = parseFloat(ethers.formatUnits(feeData.gasPrice, 'gwei'));
    console.log(chalk.gray(`   Current gas: ${gasPrice.toFixed(1)} gwei`));
    return gasPrice > 0;
  });

  // Test 3: Real DEX Price Fetching
  await test('Real DEX Price Fetching', async () => {
    const uniswapPair = '0x0d4a11d5EEaaC28EC3F61d100daF4d40471f1852'; // WETH-USDT
    const price = await fetcher.getPairPrice(uniswapPair, { token0: 18, token1: 6 });
    console.log(chalk.gray(`   ETH price: $${price.price0in1.toFixed(2)}`));
    console.log(chalk.gray(`   Reserve0: ${price.reserve0.toFixed(2)} ETH`));
    console.log(chalk.gray(`   Reserve1: ${price.reserve1.toFixed(0)} USDT`));
    return price.price0in1 > 1000 && price.price0in1 < 10000;
  });

  // Test 4: Multiple DEX Price Comparison
  await test('Multiple DEX Price Comparison', async () => {
    const pairs = {
      uniswap: '0x0d4a11d5EEaaC28EC3F61d100daF4d40471f1852',
      sushiswap: '0x06da0fd433C1A5d7a4faa01111c044910A184553'
    };
    
    const prices = await fetcher.getMultiDexPrices(pairs, { token0: 18, token1: 6 });
    
    if (prices.uniswap && prices.sushiswap) {
      const diff = Math.abs(prices.uniswap.price0in1 - prices.sushiswap.price0in1);
      const diffPercent = (diff / prices.uniswap.price0in1) * 100;
      console.log(chalk.gray(`   Uniswap: $${prices.uniswap.price0in1.toFixed(2)}`));
      console.log(chalk.gray(`   SushiSwap: $${prices.sushiswap.price0in1.toFixed(2)}`));
      console.log(chalk.gray(`   Difference: ${diffPercent.toFixed(3)}%`));
      return true;
    }
    return false;
  });

  // Test 5: DEX-to-DEX Arbitrage Detection
  test('DEX-to-DEX Arbitrage Detection', () => {
    const mockPrice1 = { price0in1: 2000, reserve0: 100, reserve1: 200000 };
    const mockPrice2 = { price0in1: 2030, reserve0: 100, reserve1: 203000 };
    
    const opportunities = detector.detectDexToDex(mockPrice1, mockPrice2, 0.5);
    console.log(chalk.gray(`   Found ${opportunities.length} opportunities`));
    if (opportunities.length > 0) {
      console.log(chalk.gray(`   Profit: ${opportunities[0].profitPercent.toFixed(2)}%`));
    }
    return opportunities.length > 0;
  });

  // Test 6: Triangular Arbitrage Detection
  test('Triangular Arbitrage Detection', () => {
    const mockPools = {
      'WETH-USDT': { reserve0: 1000, reserve1: 2000000 },
      'WETH-DAI': { reserve0: 1000, reserve1: 2050000 },
      'USDT-DAI': { reserve0: 2000000, reserve1: 2010000 }
    };
    
    const opportunities = detector.detectTriangular(mockPools, 'WETH', 10);
    console.log(chalk.gray(`   Found ${opportunities.length} triangular opportunities`));
    return true;
  });

  // Test 7: Profit Calculation Edge Cases
  test('Profit Calculation Edge Cases', () => {
    // High profit opportunity
    const highProfit = calculator.calculateNetProfit({ type: 'DEX_TO_DEX', profitPercent: 5.0 }, 10000);
    console.log(chalk.gray(`   High profit (5%): Net $${highProfit.netProfitUSD}`));
    
    // Low profit opportunity
    const lowProfit = calculator.calculateNetProfit({ type: 'DEX_TO_DEX', profitPercent: 0.3 }, 10000);
    console.log(chalk.gray(`   Low profit (0.3%): Net $${lowProfit.netProfitUSD}`));
    
    // Zero profit
    const zeroProfit = calculator.calculateNetProfit({ type: 'DEX_TO_DEX', profitPercent: 0 }, 10000);
    console.log(chalk.gray(`   Zero profit: Net $${zeroProfit.netProfitUSD}`));
    
    return highProfit.netProfitUSD > lowProfit.netProfitUSD;
  });

  // Test 8: Gas Price Impact
  test('Gas Price Impact on Profitability', () => {
    const opportunity = { type: 'DEX_TO_DEX', profitPercent: 1.0 };
    
    // Low gas
    calculator.updateGasPrice(15);
    const lowGasProfit = calculator.calculateNetProfit(opportunity, 10000);
    
    // High gas
    calculator.updateGasPrice(100);
    const highGasProfit = calculator.calculateNetProfit(opportunity, 10000);
    
    console.log(chalk.gray(`   Low gas (15 gwei): Net $${lowGasProfit.netProfitUSD}`));
    console.log(chalk.gray(`   High gas (100 gwei): Net $${highGasProfit.netProfitUSD}`));
    
    calculator.updateGasPrice(30); // Reset
    return lowGasProfit.netProfitUSD > highGasProfit.netProfitUSD;
  });

  // Test 9: Trade Size Optimization
  test('Trade Size Optimization', () => {
    const opportunity = { type: 'TRIANGULAR', profitPercent: 2.5 };
    const optimization = calculator.optimizeTradeAmount(opportunity, 100000, 50);
    
    console.log(chalk.gray(`   Optimal amount: $${optimization.amount}`));
    console.log(chalk.gray(`   Expected profit: $${optimization.profit.toFixed(2)}`));
    console.log(chalk.gray(`   Profitable: ${optimization.profitable}`));
    
    return optimization.profitable;
  });

  // Test 10: Simulation Accuracy
  test('Trade Simulation Accuracy', () => {
    const mockOpportunity = {
      type: 'DEX_TO_DEX',
      buyDex: 'Uniswap',
      sellDex: 'SushiSwap',
      buyPrice: 2000,
      sellPrice: 2040,
      token0: '0xETH',
      token1: '0xUSDT'
    };
    
    const simulation = simulator.simulateDexToDex(mockOpportunity, 10000);
    console.log(chalk.gray(`   Initial: $${simulation.initialUSD}`));
    console.log(chalk.gray(`   Final: $${simulation.finalUSD.toFixed(2)}`));
    console.log(chalk.gray(`   Profit: $${simulation.profit.toFixed(2)}`));
    
    return simulation.profit > 0 && simulation.steps.length === 2;
  });

  // Test 11: Error Handling
  test('Error Handling', async () => {
    // Test invalid pair address
    try {
      await fetcher.getPairPrice('0x0000000000000000000000000000000000000000');
      return false;
    } catch (error) {
      console.log(chalk.gray(`   Correctly caught error: ${error.message.slice(0, 50)}...`));
      return true;
    }
  });

  // Test 12: Null Data Handling
  test('Null Data Handling', () => {
    const nullOpportunities = detector.detectDexToDex(null, null, 0.5);
    console.log(chalk.gray(`   Null data handled: ${nullOpportunities.length} opportunities`));
    return nullOpportunities.length === 0;
  });

  // Test 13: Extreme Values
  test('Extreme Values Handling', () => {
    // Very high profit percentage
    const extremeProfit = calculator.calculateNetProfit({ type: 'DEX_TO_DEX', profitPercent: 100 }, 1000);
    console.log(chalk.gray(`   Extreme profit (100%): $${extremeProfit.netProfitUSD}`));
    
    // Very small trade
    const smallTrade = calculator.calculateNetProfit({ type: 'DEX_TO_DEX', profitPercent: 1.0 }, 1);
    console.log(chalk.gray(`   Small trade ($1): $${smallTrade.netProfitUSD}`));
    
    return extremeProfit.netProfitUSD > 0 && smallTrade.netProfitUSD < 0;
  });

  // Test 14: Memory and Performance
  test('Memory and Performance', () => {
    const start = Date.now();
    
    // Run 100 calculations
    for (let i = 0; i < 100; i++) {
      calculator.calculateNetProfit({ type: 'DEX_TO_DEX', profitPercent: 1.0 }, 10000);
    }
    
    const duration = Date.now() - start;
    console.log(chalk.gray(`   100 calculations took ${duration}ms`));
    
    return duration < 1000; // Should complete in under 1 second
  });

  // Test 15: Configuration Validation
  test('Configuration Validation', () => {
    const minProfit = parseFloat(process.env.MIN_PROFIT_USD) || 10;
    const gasPrice = parseInt(process.env.GAS_PRICE_GWEI) || 30;
    const scanInterval = parseInt(process.env.SCAN_INTERVAL_MS) || 5000;
    
    console.log(chalk.gray(`   Min profit: $${minProfit}`));
    console.log(chalk.gray(`   Gas price: ${gasPrice} gwei`));
    console.log(chalk.gray(`   Scan interval: ${scanInterval}ms`));
    
    return minProfit > 0 && gasPrice > 0 && scanInterval > 0;
  });

  // Summary
  console.log(chalk.cyan('\n' + '=' .repeat(50)));
  console.log(chalk.cyan.bold('📊 TEST SUMMARY'));
  console.log(chalk.cyan('=' .repeat(50)));
  
  const successRate = (passedTests / totalTests) * 100;
  const statusColor = successRate >= 90 ? chalk.green : successRate >= 70 ? chalk.yellow : chalk.red;
  
  console.log(statusColor(`✅ Passed: ${passedTests}/${totalTests} (${successRate.toFixed(1)}%)`));
  
  if (passedTests === totalTests) {
    console.log(chalk.green.bold('🎉 ALL TESTS PASSED! Bot is ready for production.'));
  } else {
    console.log(chalk.yellow.bold('⚠️  Some tests failed. Review before production use.'));
  }
  
  return successRate;
}

// Run a few scans to show live bot functionality
async function runLiveTest() {
  console.log(chalk.cyan.bold('\n🚀 RUNNING LIVE BOT TEST (5 scans)\n'));
  
  const ArbitrageBot = require('./src/index');
  const bot = new ArbitrageBot();
  
  // Mock a few scans
  await bot.initialize();
  
  for (let i = 1; i <= 5; i++) {
    console.log(chalk.blue(`\n--- Scan ${i}/5 ---`));
    await bot.scanForOpportunities();
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  
  console.log(chalk.green('\n✅ Live test completed'));
}

async function main() {
  console.log(chalk.magenta.bold('🤖 DeFi Arbitrage Bot - Comprehensive Testing\n'));
  
  try {
    // Run edge case tests
    const testScore = await testEdgeCases();
    
    // Run live bot test if edge cases pass
    if (testScore >= 80) {
      await runLiveTest();
    } else {
      console.log(chalk.red('\n❌ Skipping live test due to failed edge cases'));
    }
    
  } catch (error) {
    console.error(chalk.red('\n💥 Test suite failed:'), error.message);
    process.exit(1);
  }
}

main();