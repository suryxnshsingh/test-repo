const { ethers } = require('ethers');

class ArbitrageDetector {
  constructor() {
    this.triangles = [
      ['WETH', 'USDT', 'DAI'],
      ['WETH', 'USDC', 'DAI'], 
      ['WETH', 'USDT', 'USDC'],
      ['WETH', 'WBTC', 'USDT'],
      ['WETH', 'WBTC', 'USDC'],
      ['WBTC', 'USDT', 'USDC'],
      ['DAI', 'USDC', 'USDT'],
      ['WETH', 'LINK', 'USDT'],
      ['WETH', 'UNI', 'USDT']
    ];
  }

  detectDexToDex(pricesDex1, pricesDex2, minProfitPercent = 0.5, dexNames = { dex1: 'Uniswap', dex2: 'SushiSwap' }) {
    const opportunities = [];
    
    if (!pricesDex1 || !pricesDex2) {
      return opportunities;
    }

    const priceDiff = pricesDex2.price0in1 - pricesDex1.price0in1;
    const diffPercent = Math.abs(priceDiff / pricesDex1.price0in1) * 100;
    
    if (diffPercent > minProfitPercent) {
      const buyDex = priceDiff > 0 ? dexNames.dex1 : dexNames.dex2;
      const sellDex = priceDiff > 0 ? dexNames.dex2 : dexNames.dex1;
      const buyPrice = Math.min(pricesDex1.price0in1, pricesDex2.price0in1);
      const sellPrice = Math.max(pricesDex1.price0in1, pricesDex2.price0in1);

      opportunities.push({
        type: 'DEX_TO_DEX',
        buyDex,
        sellDex,
        profitPercent: diffPercent,
        buyPrice,
        sellPrice,
        token0: pricesDex1.token0,
        token1: pricesDex1.token1,
        buyDexData: priceDiff < 0 ? pricesDex1 : pricesDex2,
        sellDexData: priceDiff < 0 ? pricesDex2 : pricesDex1,
        dexNames
      });
    }
    
    return opportunities;
  }

  calculateSwapOutput(amountIn, reserveIn, reserveOut) {
    if (!amountIn || !reserveIn || !reserveOut || amountIn <= 0 || reserveIn <= 0 || reserveOut <= 0) {
      return 0;
    }

    try {
      const amountInStr = amountIn.toFixed(18);
      const reserveInStr = reserveIn.toFixed(18);
      const reserveOutStr = reserveOut.toFixed(18);

      const amountInBN = ethers.parseUnits(amountInStr, 18);
      const reserveInBN = ethers.parseUnits(reserveInStr, 18);
      const reserveOutBN = ethers.parseUnits(reserveOutStr, 18);

      const amountInWithFee = amountInBN * 997n;
      const numerator = amountInWithFee * reserveOutBN;
      const denominator = (reserveInBN * 1000n) + amountInWithFee;
      const amountOut = numerator / denominator;

      const result = parseFloat(ethers.formatUnits(amountOut, 18));
      return isNaN(result) ? 0 : result;
    } catch (error) {
      console.warn(`Swap calculation error: ${error.message}`);
      return 0;
    }
  }

  detectTriangular(pools, startToken, startAmount) {
    const opportunities = [];
    
    for (const triangle of this.triangles) {
      if (triangle[0] !== startToken) continue;
      
      try {
        let currentAmount = startAmount;
        const path = [triangle[0]];
        let validPath = true;
        
        for (let i = 0; i < triangle.length; i++) {
          const tokenIn = triangle[i];
          const tokenOut = triangle[(i + 1) % triangle.length];
          
          const poolKey1 = `${tokenIn}-${tokenOut}`;
          const poolKey2 = `${tokenOut}-${tokenIn}`;
          const pool = pools[poolKey1] || pools[poolKey2];
          
          if (!pool) {
            validPath = false;
            break;
          }
          
          const isReversed = !!pools[poolKey2] && !pools[poolKey1];
          const reserveIn = isReversed ? pool.reserve1 : pool.reserve0;
          const reserveOut = isReversed ? pool.reserve0 : pool.reserve1;
          
          if (reserveIn === 0 || reserveOut === 0) {
            validPath = false;
            break;
          }
          
          if (currentAmount > reserveIn * 0.1) {
            validPath = false;
            break;
          }
          
          currentAmount = this.calculateSwapOutput(currentAmount, reserveIn, reserveOut);
          path.push(tokenOut);
        }
        
        if (validPath) {
          const profit = currentAmount - startAmount;
          const profitPercent = (profit / startAmount) * 100;
          
          if (profit > 0 && profitPercent > 0.5) {
            opportunities.push({
              type: 'TRIANGULAR',
              path: [...path],
              startAmount,
              finalAmount: currentAmount,
              profit,
              profitPercent,
              startToken
            });
          }
        }
      } catch (error) {
        console.warn(`Error in triangular detection for ${triangle.join('->')}:`, error.message);
      }
    }
    
    return opportunities;
  }

  findBestOpportunity(opportunities, minProfitUSD = 10) {
    if (!opportunities || opportunities.length === 0) {
      return null;
    }

    const profitable = opportunities.filter(opp => {
      if (opp.type === 'TRIANGULAR') {
        return opp.profit > 0 && opp.profitPercent > 0.5;
      }
      return opp.profitPercent > 0.5;
    });

    if (profitable.length === 0) return null;

    return profitable.sort((a, b) => {
      const profitA = a.type === 'TRIANGULAR' ? a.profitPercent : a.profitPercent;
      const profitB = b.type === 'TRIANGULAR' ? b.profitPercent : b.profitPercent;
      return profitB - profitA;
    })[0];
  }

  validateOpportunity(opportunity, maxPriceImpact = 0.1) {
    if (opportunity.type === 'DEX_TO_DEX') {
      const buyReserve = opportunity.buyDexData.reserve0;
      const sellReserve = opportunity.sellDexData.reserve0;
      
      if (buyReserve < 1 || sellReserve < 1) {
        return { valid: false, reason: 'Insufficient liquidity' };
      }
    }

    return { valid: true };
  }
}

module.exports = ArbitrageDetector;