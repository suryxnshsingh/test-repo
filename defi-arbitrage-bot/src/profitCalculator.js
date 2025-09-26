class ProfitCalculator {
  constructor(gasPriceGwei = 30, ethPriceUSD = 2000) {
    this.gasPriceGwei = gasPriceGwei;
    this.ethPriceUSD = ethPriceUSD;
  }

  updateGasPrice(newGasPriceGwei) {
    this.gasPriceGwei = newGasPriceGwei;
  }

  updateEthPrice(newEthPriceUSD) {
    this.ethPriceUSD = newEthPriceUSD;
  }

  calculateNetProfit(opportunity, tradeAmountUSD) {
    const { type, profitPercent } = opportunity;
    
    const grossProfitUSD = (profitPercent / 100) * tradeAmountUSD;
    
    const numSwaps = type === 'TRIANGULAR' ? 3 : 2;
    const swapFeesUSD = tradeAmountUSD * 0.003 * numSwaps;
    
    const gasUnits = type === 'TRIANGULAR' ? 400000 : 300000;
    const gasCostETH = (gasUnits * this.gasPriceGwei) / 1e9;
    const gasCostUSD = gasCostETH * this.ethPriceUSD;
    
    const slippageUSD = tradeAmountUSD * 0.01;
    
    const netProfitUSD = grossProfitUSD - swapFeesUSD - gasCostUSD - slippageUSD;
    const netProfitPercent = (netProfitUSD / tradeAmountUSD) * 100;
    
    return {
      grossProfitUSD: parseFloat(grossProfitUSD.toFixed(2)),
      swapFeesUSD: parseFloat(swapFeesUSD.toFixed(2)),
      gasCostUSD: parseFloat(gasCostUSD.toFixed(2)),
      slippageUSD: parseFloat(slippageUSD.toFixed(2)),
      netProfitUSD: parseFloat(netProfitUSD.toFixed(2)),
      netProfitPercent: parseFloat(netProfitPercent.toFixed(4)),
      breakdown: {
        'Gross Profit': `$${grossProfitUSD.toFixed(2)}`,
        'Swap Fees': `-$${swapFeesUSD.toFixed(2)}`,
        'Gas Cost': `-$${gasCostUSD.toFixed(2)}`,
        'Slippage': `-$${slippageUSD.toFixed(2)}`,
        'Net Profit': `$${netProfitUSD.toFixed(2)}`
      }
    };
  }

  calculateMinTradeAmount(opportunity, minNetProfitUSD = 10) {
    const { type, profitPercent } = opportunity;
    
    if (profitPercent <= 0) return null;
    
    const numSwaps = type === 'TRIANGULAR' ? 3 : 2;
    const swapFeePercent = 0.3 * numSwaps;
    const slippagePercent = 1.0;
    
    const gasUnits = type === 'TRIANGULAR' ? 400000 : 300000;
    const gasCostETH = (gasUnits * this.gasPriceGwei) / 1e9;
    const gasCostUSD = gasCostETH * this.ethPriceUSD;
    
    const netProfitPercent = profitPercent - swapFeePercent - slippagePercent;
    
    if (netProfitPercent <= 0) return null;
    
    const minTradeAmount = (minNetProfitUSD + gasCostUSD) / (netProfitPercent / 100);
    
    return parseFloat(minTradeAmount.toFixed(2));
  }

  isProfitable(opportunity, tradeAmountUSD, minNetProfitUSD = 10) {
    const calculation = this.calculateNetProfit(opportunity, tradeAmountUSD);
    return calculation.netProfitUSD >= minNetProfitUSD;
  }

  optimizeTradeAmount(opportunity, maxTradeUSD = 100000, minProfitUSD = 10) {
    if (!opportunity || opportunity.profitPercent <= 0) {
      return { amount: 0, profit: 0, profitable: false };
    }

    let bestAmount = 0;
    let bestProfit = 0;
    let profitable = false;

    for (let amount = 1000; amount <= maxTradeUSD; amount += 1000) {
      const calculation = this.calculateNetProfit(opportunity, amount);
      
      if (calculation.netProfitUSD > bestProfit && calculation.netProfitUSD >= minProfitUSD) {
        bestAmount = amount;
        bestProfit = calculation.netProfitUSD;
        profitable = true;
      }
      
      if (calculation.netProfitUSD < minProfitUSD && amount > 10000) {
        break;
      }
    }

    return {
      amount: bestAmount,
      profit: bestProfit,
      profitable,
      profitPercent: bestAmount > 0 ? (bestProfit / bestAmount) * 100 : 0
    };
  }

  calculateROI(opportunity, tradeAmountUSD) {
    const calculation = this.calculateNetProfit(opportunity, tradeAmountUSD);
    return {
      roi: calculation.netProfitPercent,
      paybackTime: calculation.netProfitUSD > 0 ? tradeAmountUSD / calculation.netProfitUSD : Infinity,
      profitable: calculation.netProfitUSD > 0
    };
  }

  estimateGasCost(transactionType = 'swap') {
    const gasEstimates = {
      approval: 50000,
      swap: 150000,
      triangular: 400000,
      dexToDex: 300000
    };

    const gasUnits = gasEstimates[transactionType] || gasEstimates.swap;
    const gasCostETH = (gasUnits * this.gasPriceGwei) / 1e9;
    const gasCostUSD = gasCostETH * this.ethPriceUSD;

    return {
      gasUnits,
      gasCostETH: parseFloat(gasCostETH.toFixed(6)),
      gasCostUSD: parseFloat(gasCostUSD.toFixed(2))
    };
  }
}

module.exports = ProfitCalculator;