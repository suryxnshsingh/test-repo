const chalk = require('chalk');

class TradeSimulator {
  constructor() {
    this.tradeHistory = [];
  }

  simulateDexToDex(opportunity, startAmount) {
    const { buyDex, sellDex, buyPrice, sellPrice, token0, token1 } = opportunity;
    
    const tokensBought = startAmount / buyPrice;
    const buyFee = tokensBought * 0.003;
    const netTokens = tokensBought - buyFee;
    
    const usdReceived = netTokens * sellPrice;
    const sellFee = usdReceived * 0.003;
    const finalUSD = usdReceived - sellFee;
    
    const simulation = {
      type: 'DEX_TO_DEX',
      initialUSD: startAmount,
      finalUSD,
      profit: finalUSD - startAmount,
      profitPercent: ((finalUSD - startAmount) / startAmount) * 100,
      tokensBought: netTokens,
      steps: [
        `Buy ${netTokens.toFixed(4)} ${this.getTokenSymbol(token0)} on ${buyDex} for $${startAmount.toLocaleString()}`,
        `Sell ${netTokens.toFixed(4)} ${this.getTokenSymbol(token0)} on ${sellDex} for $${finalUSD.toFixed(2)}`
      ],
      details: {
        buyDex,
        sellDex,
        buyPrice: buyPrice.toFixed(2),
        sellPrice: sellPrice.toFixed(2),
        buyFee: buyFee.toFixed(4),
        sellFee: sellFee.toFixed(2)
      }
    };

    this.tradeHistory.push({
      ...simulation,
      timestamp: new Date().toISOString()
    });

    return simulation;
  }

  simulateTriangular(opportunity) {
    const { path, startAmount, finalAmount, profit, startToken } = opportunity;
    
    const simulation = {
      type: 'TRIANGULAR',
      initialAmount: startAmount,
      finalAmount,
      profit,
      profitPercent: ((finalAmount - startAmount) / startAmount) * 100,
      path: path.join(' → '),
      steps: this.generateTriangularSteps(path, startAmount, finalAmount),
      details: {
        startToken,
        hops: path.length - 1,
        pathTokens: path
      }
    };

    this.tradeHistory.push({
      ...simulation,
      timestamp: new Date().toISOString()
    });

    return simulation;
  }

  generateTriangularSteps(path, startAmount, finalAmount) {
    const steps = [];
    let currentAmount = startAmount;

    for (let i = 0; i < path.length - 1; i++) {
      const fromToken = path[i];
      const toToken = path[i + 1];
      
      const estimatedOutput = i === path.length - 2 ? 
        finalAmount : 
        currentAmount * (1 - 0.003);

      steps.push(
        `Swap ${currentAmount.toFixed(4)} ${this.getTokenSymbol(fromToken)} → ${estimatedOutput.toFixed(4)} ${this.getTokenSymbol(toToken)}`
      );
      
      currentAmount = estimatedOutput;
    }

    return steps;
  }

  getTokenSymbol(tokenAddress) {
    const tokenMap = {
      '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2': 'WETH',
      '0xdAC17F958D2ee523a2206206994597C13D831ec7': 'USDT',
      '0x6B175474E89094C44Da98b954EedeAC495271d0F': 'DAI',
      '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48': 'USDC',
      'WETH': 'WETH',
      'USDT': 'USDT',
      'DAI': 'DAI',
      'USDC': 'USDC'
    };
    
    return tokenMap[tokenAddress] || tokenAddress.slice(0, 6) + '...';
  }

  displaySimulation(simulation) {
    console.log(chalk.yellow.bold('\n📊 TRADE SIMULATION'));
    console.log(chalk.gray('═'.repeat(50)));
    
    console.log(chalk.cyan(`Type: ${simulation.type}`));
    
    if (simulation.type === 'DEX_TO_DEX') {
      console.log(chalk.cyan(`Route: ${simulation.details.buyDex} → ${simulation.details.sellDex}`));
      console.log(chalk.white(`Initial: $${simulation.initialUSD.toLocaleString()}`));
      console.log(chalk.white(`Final: $${simulation.finalUSD.toFixed(2)}`));
    } else {
      console.log(chalk.cyan(`Path: ${simulation.path}`));
      console.log(chalk.white(`Initial: ${simulation.initialAmount.toFixed(4)} ${simulation.details.startToken}`));
      console.log(chalk.white(`Final: ${simulation.finalAmount.toFixed(4)} ${simulation.details.startToken}`));
    }
    
    const profitColor = simulation.profit > 0 ? chalk.green : chalk.red;
    console.log(profitColor(`Profit: ${simulation.profit > 0 ? '+' : ''}$${simulation.profit.toFixed(2)} (${simulation.profitPercent.toFixed(2)}%)`));
    
    console.log(chalk.yellow('\nExecution Steps:'));
    simulation.steps.forEach((step, i) => {
      console.log(chalk.gray(`  ${i + 1}. ${step}`));
    });
    
    console.log(chalk.gray('═'.repeat(50)));
  }

  calculateActualSwapAmounts(opportunity, tradeAmount) {
    if (opportunity.type === 'DEX_TO_DEX') {
      return this.calculateDexToDexAmounts(opportunity, tradeAmount);
    } else {
      return this.calculateTriangularAmounts(opportunity, tradeAmount);
    }
  }

  calculateDexToDexAmounts(opportunity, tradeAmount) {
    const { buyDexData, sellDexData } = opportunity;
    
    const amountIn = tradeAmount;
    
    const tokensFromBuy = this.calculateSwapOutput(
      amountIn / buyDexData.price0in1,
      buyDexData.reserve1,
      buyDexData.reserve0
    );
    
    const usdFromSell = this.calculateSwapOutput(
      tokensFromBuy,
      sellDexData.reserve0,
      sellDexData.reserve1
    );
    
    return {
      initialUSD: amountIn,
      tokensReceived: tokensFromBuy,
      finalUSD: usdFromSell,
      realProfit: usdFromSell - amountIn,
      priceImpact: this.calculatePriceImpact(amountIn, buyDexData.reserve1)
    };
  }

  calculateSwapOutput(amountIn, reserveIn, reserveOut) {
    const amountInWithFee = amountIn * 0.997;
    const numerator = amountInWithFee * reserveOut;
    const denominator = reserveIn + amountInWithFee;
    return numerator / denominator;
  }

  calculatePriceImpact(tradeAmount, poolReserve) {
    return (tradeAmount / poolReserve) * 100;
  }

  getTradeHistory(limit = 10) {
    return this.tradeHistory.slice(-limit);
  }

  getStats() {
    if (this.tradeHistory.length === 0) {
      return { totalTrades: 0, avgProfit: 0, successRate: 0 };
    }

    const totalTrades = this.tradeHistory.length;
    const profitableTrades = this.tradeHistory.filter(trade => trade.profit > 0);
    const totalProfit = this.tradeHistory.reduce((sum, trade) => sum + trade.profit, 0);
    
    return {
      totalTrades,
      successRate: (profitableTrades.length / totalTrades) * 100,
      avgProfit: totalProfit / totalTrades,
      totalProfit,
      bestTrade: this.tradeHistory.reduce((best, current) => 
        current.profit > best.profit ? current : best, this.tradeHistory[0]
      )
    };
  }

  logSimulationResult(simulation, profitCalculation) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      type: simulation.type,
      grossProfit: simulation.profit,
      netProfit: profitCalculation.netProfitUSD,
      profitable: profitCalculation.netProfitUSD > 0,
      path: simulation.type === 'TRIANGULAR' ? simulation.path : `${simulation.details?.buyDex} → ${simulation.details?.sellDex}`
    };

    console.log(chalk.gray(`[${timestamp}] Logged simulation: ${logEntry.profitable ? '✅' : '❌'} ${logEntry.path}`));
    
    return logEntry;
  }
}

module.exports = TradeSimulator;