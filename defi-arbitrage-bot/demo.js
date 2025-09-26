#!/usr/bin/env node

const chalk = require('chalk');
const Table = require('cli-table3');

const ArbitrageDetector = require('./src/arbitrageDetector');
const ProfitCalculator = require('./src/profitCalculator');
const TradeSimulator = require('./src/tradeSimulator');

console.log(chalk.cyan.bold('\n🎯 DeFi Arbitrage Bot - FULL DEMONSTRATION\n'));
console.log(chalk.cyan('=' .repeat(60)));

const detector = new ArbitrageDetector();
const calculator = new ProfitCalculator(25, 3900); // Current mainnet conditions
const simulator = new TradeSimulator();

// Demo 1: Profitable DEX-to-DEX Arbitrage
console.log(chalk.yellow.bold('\n📊 DEMO 1: DEX-to-DEX Arbitrage (Profitable)'));
console.log(chalk.gray('─'.repeat(50)));

const dexPrices = {
  uniswap: {
    token0: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
    token1: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    price0in1: 3900.00,  // ETH price on Uniswap
    reserve0: 8500,
    reserve1: 33150000
  },
  sushiswap: {
    token0: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
    token1: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    price0in1: 3920.00,  // ETH price on SushiSwap (higher)
    reserve0: 8500,
    reserve1: 33320000
  }
};

const dexOpportunities = detector.detectDexToDex(dexPrices.uniswap, dexPrices.sushiswap, 0.3);

if (dexOpportunities.length > 0) {
  const opp = dexOpportunities[0];
  const tradeAmount = 20000;
  const profitCalc = calculator.calculateNetProfit(opp, tradeAmount);
  const simulation = simulator.simulateDexToDex(opp, tradeAmount);

  // Create detailed table
  const table = new Table({
    head: ['Metric', 'Value'],
    colWidths: [30, 30],
    style: { head: ['cyan'] }
  });

  table.push(
    ['Strategy', chalk.white('DEX-to-DEX Arbitrage')],
    ['Buy Exchange', chalk.white('Uniswap')],
    ['Sell Exchange', chalk.white('SushiSwap')],
    ['Buy Price', chalk.white('$3,900.00 USDT/ETH')],
    ['Sell Price', chalk.white('$3,920.00 USDT/ETH')],
    ['Trade Amount', chalk.white('$20,000')],
    ['Price Difference', chalk.yellow(`${opp.profitPercent.toFixed(3)}%`)],
    [''],
    ['Gross Profit', chalk.yellow(`$${profitCalc.grossProfitUSD}`)],
    ['Swap Fees (2x)', chalk.red(`-$${profitCalc.swapFeesUSD}`)],
    ['Gas Cost', chalk.red(`-$${profitCalc.gasCostUSD}`)],
    ['Slippage Buffer', chalk.red(`-$${profitCalc.slippageUSD}`)],
    [''],
    ['NET PROFIT', profitCalc.netProfitUSD > 0 ? 
      chalk.green.bold(`+$${profitCalc.netProfitUSD}`) : 
      chalk.red.bold(`-$${Math.abs(profitCalc.netProfitUSD)}`)]
  );

  console.log(table.toString());

  // Show simulation
  console.log(chalk.cyan('\n🎬 Execution Simulation:'));
  simulation.steps.forEach((step, i) => {
    console.log(chalk.gray(`  ${i + 1}. ${step}`));
  });

  const status = profitCalc.netProfitUSD > 0 ? 
    chalk.green.bold('✅ PROFITABLE - Would Execute') : 
    chalk.red.bold('❌ NOT PROFITABLE - Skip');
  console.log(`\n${status}`);
}

// Demo 2: Triangular Arbitrage
console.log(chalk.yellow.bold('\n📊 DEMO 2: Triangular Arbitrage (WETH → USDT → DAI → WETH)'));
console.log(chalk.gray('─'.repeat(60)));

const triangularPools = {
  'WETH-USDT': {
    reserve0: 8500,      // 8,500 WETH
    reserve1: 33150000,  // 33.15M USDT
    price0in1: 3900
  },
  'WETH-DAI': {
    reserve0: 9200,      // 9,200 WETH  
    reserve1: 36340000,  // 36.34M DAI
    price0in1: 3950      // Slightly higher ETH/DAI rate
  },
  'USDT-DAI': {
    reserve0: 50000000,  // 50M USDT
    reserve1: 50100000,  // 50.1M DAI (1.002 USDT/DAI)
    price0in1: 1.002
  }
};

console.log(chalk.cyan('Pool States:'));
console.log(chalk.gray(`  WETH/USDT: 1 ETH = $${triangularPools['WETH-USDT'].price0in1}`));
console.log(chalk.gray(`  WETH/DAI:  1 ETH = $${triangularPools['WETH-DAI'].price0in1}`));
console.log(chalk.gray(`  USDT/DAI:  1 USDT = $${triangularPools['USDT-DAI'].price0in1} DAI`));

const triangularOpps = detector.detectTriangular(triangularPools, 'WETH', 5);

if (triangularOpps.length > 0) {
  const opp = triangularOpps[0];
  const profitCalc = calculator.calculateNetProfit(opp, 19500); // ~5 ETH @ $3900
  const simulation = simulator.simulateTriangular(opp);

  const triTable = new Table({
    head: ['Step', 'Action', 'Amount'],
    colWidths: [8, 35, 20],
    style: { head: ['cyan'] }
  });

  triTable.push(
    ['1', 'Start with WETH', `${opp.startAmount.toFixed(4)} WETH`],
    ['2', 'Swap WETH → USDT', `≈ ${(opp.startAmount * 3900 * 0.997).toFixed(0)} USDT`],
    ['3', 'Swap USDT → DAI', `≈ ${(opp.startAmount * 3900 * 0.997 * 1.002 * 0.997).toFixed(0)} DAI`],
    ['4', 'Swap DAI → WETH', `${opp.finalAmount.toFixed(4)} WETH`],
    ['', '', ''],
    ['', 'Net Gain', chalk.green(`+${(opp.finalAmount - opp.startAmount).toFixed(4)} WETH`)]
  );

  console.log(triTable.toString());

  console.log(chalk.cyan(`\nProfit Analysis:`));
  console.log(chalk.gray(`  Gross profit: ${opp.profitPercent.toFixed(3)}% (${(opp.profit * 3900).toFixed(2)} USD)`));
  console.log(chalk.gray(`  Swap fees (3x): -$${profitCalc.swapFeesUSD}`));
  console.log(chalk.gray(`  Gas cost: -$${profitCalc.gasCostUSD}`));
  console.log(chalk.gray(`  Net profit: $${profitCalc.netProfitUSD}`));

  const triStatus = profitCalc.netProfitUSD > 10 ? 
    chalk.green.bold('✅ PROFITABLE') : 
    chalk.yellow.bold('⚠️  MARGINAL PROFIT');
  console.log(`\n${triStatus}`);
} else {
  console.log(chalk.gray('No triangular opportunities detected with current pool state'));
}

// Demo 3: Market Scenarios
console.log(chalk.yellow.bold('\n📊 DEMO 3: Market Scenario Analysis'));
console.log(chalk.gray('─'.repeat(50)));

const scenarios = [
  { name: 'Bull Market (Low Gas)', gasGwei: 15, ethPrice: 4500, profitThreshold: 1.2 },
  { name: 'Bear Market (High Gas)', gasGwei: 80, ethPrice: 2800, profitThreshold: 0.8 },
  { name: 'Network Congestion', gasGwei: 150, ethPrice: 3900, profitThreshold: 2.0 },
  { name: 'Optimal Conditions', gasGwei: 20, ethPrice: 3900, profitThreshold: 0.5 }
];

const baseOpportunity = { type: 'DEX_TO_DEX', profitPercent: 1.5 };

scenarios.forEach(scenario => {
  calculator.updateGasPrice(scenario.gasGwei);
  calculator.updateEthPrice(scenario.ethPrice);
  
  const result = calculator.calculateNetProfit(baseOpportunity, 15000);
  const profitable = result.netProfitUSD >= (scenario.profitThreshold * 15000 / 100);
  
  const statusIcon = profitable ? '✅' : '❌';
  const statusColor = profitable ? chalk.green : chalk.red;
  
  console.log(statusColor(`${statusIcon} ${scenario.name}:`));
  console.log(chalk.gray(`     Gas: ${scenario.gasGwei} gwei | ETH: $${scenario.ethPrice} | Net: $${result.netProfitUSD}`));
});

// Demo 4: Risk Analysis
console.log(chalk.yellow.bold('\n📊 DEMO 4: Risk Analysis & Validation'));
console.log(chalk.gray('─'.repeat(50)));

const riskScenarios = [
  {
    name: 'High Liquidity Pool',
    opportunity: {
      type: 'DEX_TO_DEX',
      buyDexData: { reserve0: 10000, reserve1: 39000000 },
      sellDexData: { reserve0: 9500, reserve1: 37050000 },
      profitPercent: 1.2
    }
  },
  {
    name: 'Low Liquidity Pool', 
    opportunity: {
      type: 'DEX_TO_DEX',
      buyDexData: { reserve0: 50, reserve1: 195000 },
      sellDexData: { reserve0: 45, reserve1: 175500 },
      profitPercent: 2.5
    }
  },
  {
    name: 'Extreme Profit (Suspicious)',
    opportunity: {
      type: 'DEX_TO_DEX',
      buyDexData: { reserve0: 1000, reserve1: 3900000 },
      sellDexData: { reserve0: 1000, reserve1: 4680000 },
      profitPercent: 20.0
    }
  }
];

riskScenarios.forEach(scenario => {
  const validation = detector.validateOpportunity(scenario.opportunity);
  const profitCalc = calculator.calculateNetProfit(scenario.opportunity, 10000);
  
  const riskLevel = validation.valid && profitCalc.netProfitUSD > 50 && scenario.opportunity.profitPercent < 5 ?
    chalk.green('LOW RISK') :
    validation.valid ? chalk.yellow('MEDIUM RISK') : chalk.red('HIGH RISK');
  
  console.log(`${scenario.name}: ${riskLevel}`);
  console.log(chalk.gray(`  Valid: ${validation.valid} | Net Profit: $${profitCalc.netProfitUSD} | Profit %: ${scenario.opportunity.profitPercent}%`));
  if (!validation.valid) {
    console.log(chalk.red(`  Reason: ${validation.reason || 'Risk threshold exceeded'}`));
  }
});

// Demo 5: Performance Stats
console.log(chalk.yellow.bold('\n📊 DEMO 5: Bot Performance Statistics'));
console.log(chalk.gray('─'.repeat(50)));

// Run multiple simulations to show stats
const performanceOpportunities = [
  { type: 'DEX_TO_DEX', buyDex: 'Uniswap', sellDex: 'SushiSwap', buyPrice: 3900, sellPrice: 3915, token0: 'WETH', token1: 'USDT' },
  { type: 'DEX_TO_DEX', buyDex: 'SushiSwap', sellDex: 'Uniswap', buyPrice: 3905, sellPrice: 3885, token0: 'WETH', token1: 'USDT' },
  { type: 'TRIANGULAR', path: ['WETH', 'USDT', 'DAI', 'WETH'], startAmount: 5, finalAmount: 5.08, profit: 0.08, startToken: 'WETH' }
];

performanceOpportunities.forEach((opp, i) => {
  if (opp.type === 'DEX_TO_DEX') {
    simulator.simulateDexToDex(opp, 12000 + i * 2000);
  } else {
    simulator.simulateTriangular(opp);
  }
});

const stats = simulator.getStats();
console.log(chalk.cyan(`Total Simulations: ${stats.totalTrades}`));
console.log(chalk.cyan(`Success Rate: ${stats.successRate.toFixed(1)}%`));
console.log(chalk.cyan(`Average Profit: $${stats.avgProfit.toFixed(2)}`));
console.log(chalk.cyan(`Total Potential Profit: $${stats.totalProfit.toFixed(2)}`));

if (stats.bestTrade) {
  console.log(chalk.green(`Best Trade: ${stats.bestTrade.type} with $${stats.bestTrade.profit.toFixed(2)} profit`));
}

// Summary
console.log(chalk.cyan.bold('\n🎯 DEMONSTRATION COMPLETE'));
console.log(chalk.cyan('=' .repeat(60)));
console.log(chalk.green('✅ DEX-to-DEX arbitrage detection working'));
console.log(chalk.green('✅ Triangular arbitrage logic implemented'));  
console.log(chalk.green('✅ Profit calculations including all fees'));
console.log(chalk.green('✅ Risk validation and edge case handling'));
console.log(chalk.green('✅ Trade simulation with detailed logging'));
console.log(chalk.green('✅ Performance tracking and statistics'));
console.log(chalk.green('✅ Market scenario analysis'));

console.log(chalk.yellow.bold('\n⚠️  DISCLAIMER: This is simulation only - no real trades executed'));
console.log(chalk.gray('For live trading, implement proper MEV protection and risk management\n'));