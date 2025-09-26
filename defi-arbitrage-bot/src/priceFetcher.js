const { ethers } = require('ethers');

const PAIR_ABI = [
  'function getReserves() external view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)',
  'function token0() external view returns (address)',
  'function token1() external view returns (address)'
];

class BotError extends Error {
  constructor(type, message, details = {}) {
    super(message);
    this.type = type;
    this.details = details;
  }
}

class PriceFetcher {
  constructor(provider) {
    this.provider = provider;
  }

  async fetchWithRetry(fn, retries = 3) {
    for (let i = 0; i < retries; i++) {
      try {
        return await fn();
      } catch (error) {
        if (i === retries - 1) throw error;
        await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
      }
    }
  }

  async getPairPrice(pairAddress, tokenDecimals = { token0: 18, token1: 18 }) {
    return this.fetchWithRetry(async () => {
      const pairContract = new ethers.Contract(pairAddress, PAIR_ABI, this.provider);
      
      const [reserves, token0Address, token1Address] = await Promise.all([
        pairContract.getReserves(),
        pairContract.token0(),
        pairContract.token1()
      ]);

      const reserve0 = parseFloat(ethers.formatUnits(reserves.reserve0, tokenDecimals.token0));
      const reserve1 = parseFloat(ethers.formatUnits(reserves.reserve1, tokenDecimals.token1));

      if (reserve0 === 0 || reserve1 === 0) {
        throw new BotError('INSUFFICIENT_LIQUIDITY', 'Pool has no liquidity', { pairAddress });
      }

      return {
        token0: token0Address,
        token1: token1Address,
        reserve0,
        reserve1,
        price0in1: reserve1 / reserve0,
        price1in0: reserve0 / reserve1,
        timestamp: Date.now(),
        pairAddress
      };
    });
  }

  async getMultiDexPrices(pairAddresses, tokenDecimals = { token0: 18, token1: 18 }) {
    const prices = {};
    const promises = Object.entries(pairAddresses).map(async ([dexName, pairAddress]) => {
      try {
        const price = await this.getPairPrice(pairAddress, tokenDecimals);
        prices[dexName] = price;
      } catch (error) {
        console.error(`Error fetching ${dexName} price:`, error.message);
        prices[dexName] = null;
      }
    });

    await Promise.all(promises);
    return prices;
  }

  calculateSwapOutput(amountIn, reserveIn, reserveOut) {
    const amountInBN = ethers.parseUnits(amountIn.toString(), 18);
    const reserveInBN = ethers.parseUnits(reserveIn.toString(), 18);
    const reserveOutBN = ethers.parseUnits(reserveOut.toString(), 18);

    const amountInWithFee = amountInBN * 997n;
    const numerator = amountInWithFee * reserveOutBN;
    const denominator = (reserveInBN * 1000n) + amountInWithFee;
    const amountOut = numerator / denominator;

    return parseFloat(ethers.formatUnits(amountOut, 18));
  }

  isPriceStale(priceData, ttlMs = 5000) {
    return Date.now() - priceData.timestamp > ttlMs;
  }
}

module.exports = { PriceFetcher, BotError };