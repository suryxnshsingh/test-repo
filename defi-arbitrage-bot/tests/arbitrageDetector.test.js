const ArbitrageDetector = require('../src/arbitrageDetector');

describe('ArbitrageDetector', () => {
  let detector;

  beforeEach(() => {
    detector = new ArbitrageDetector();
  });

  describe('detectDexToDex', () => {
    test('detects profitable DEX-to-DEX opportunity', () => {
      const pricesDex1 = {
        token0: '0xETH',
        token1: '0xUSDT',
        price0in1: 2000,
        reserve0: 100,
        reserve1: 200000
      };

      const pricesDex2 = {
        token0: '0xETH',
        token1: '0xUSDT',
        price0in1: 2020,
        reserve0: 100,
        reserve1: 202000
      };

      const opportunities = detector.detectDexToDex(pricesDex1, pricesDex2, 0.5);
      
      expect(opportunities).toHaveLength(1);
      expect(opportunities[0].type).toBe('DEX_TO_DEX');
      expect(opportunities[0].profitPercent).toBeCloseTo(1.0, 1);
      expect(opportunities[0].buyDex).toBe('DEX1');
      expect(opportunities[0].sellDex).toBe('DEX2');
    });

    test('detects opportunity when DEX2 is cheaper', () => {
      const pricesDex1 = {
        price0in1: 2020,
        reserve0: 100,
        reserve1: 202000
      };

      const pricesDex2 = {
        price0in1: 2000,
        reserve0: 100,
        reserve1: 200000
      };

      const opportunities = detector.detectDexToDex(pricesDex1, pricesDex2, 0.5);
      
      expect(opportunities).toHaveLength(1);
      expect(opportunities[0].buyDex).toBe('DEX2');
      expect(opportunities[0].sellDex).toBe('DEX1');
    });

    test('returns empty array when price difference is too small', () => {
      const pricesDex1 = { price0in1: 2000 };
      const pricesDex2 = { price0in1: 2005 };

      const opportunities = detector.detectDexToDex(pricesDex1, pricesDex2, 0.5);
      
      expect(opportunities).toHaveLength(0);
    });

    test('handles null price data gracefully', () => {
      const opportunities = detector.detectDexToDex(null, null, 0.5);
      
      expect(opportunities).toHaveLength(0);
    });
  });

  describe('detectTriangular', () => {
    test('detects profitable triangular arbitrage', () => {
      const pools = {
        'WETH-USDT': {
          reserve0: 100,
          reserve1: 200000,
          price0in1: 2000
        },
        'WETH-DAI': {
          reserve0: 100,
          reserve1: 210000,
          price0in1: 2100
        },
        'USDT-DAI': {
          reserve0: 200000,
          reserve1: 202000,
          price0in1: 1.01
        }
      };

      const opportunities = detector.detectTriangular(pools, 'WETH', 1);
      
      expect(Array.isArray(opportunities)).toBe(true);
    });

    test('handles missing pool data gracefully', () => {
      const incompletePools = {
        'WETH-USDT': {
          reserve0: 100,
          reserve1: 200000
        }
      };

      const opportunities = detector.detectTriangular(incompletePools, 'WETH', 1);
      
      expect(opportunities).toHaveLength(0);
    });

    test('rejects trades with excessive price impact', () => {
      const pools = {
        'WETH-USDT': {
          reserve0: 1,
          reserve1: 2000,
          price0in1: 2000
        },
        'WETH-DAI': {
          reserve0: 1,
          reserve1: 2100,
          price0in1: 2100
        },
        'USDT-DAI': {
          reserve0: 2000,
          reserve1: 2020,
          price0in1: 1.01
        }
      };

      const opportunities = detector.detectTriangular(pools, 'WETH', 1);
      
      expect(opportunities).toHaveLength(0);
    });
  });

  describe('calculateSwapOutput', () => {
    test('calculates correct swap output using AMM formula', () => {
      const amountOut = detector.calculateSwapOutput(1, 100, 200000);
      
      expect(amountOut).toBeGreaterThan(0);
      expect(amountOut).toBeLessThan(2000);
    });

    test('returns zero for zero input', () => {
      const amountOut = detector.calculateSwapOutput(0, 100, 200000);
      
      expect(amountOut).toBe(0);
    });

    test('handles edge case with very small reserves', () => {
      const amountOut = detector.calculateSwapOutput(0.001, 0.1, 0.1);
      
      expect(amountOut).toBeGreaterThanOrEqual(0);
    });
  });

  describe('findBestOpportunity', () => {
    test('selects opportunity with highest profit percentage', () => {
      const opportunities = [
        { type: 'DEX_TO_DEX', profitPercent: 1.0 },
        { type: 'TRIANGULAR', profitPercent: 2.0, profit: 0.02 },
        { type: 'DEX_TO_DEX', profitPercent: 0.8 }
      ];

      const best = detector.findBestOpportunity(opportunities);
      
      expect(best).toBeDefined();
      expect(best.profitPercent).toBe(2.0);
    });

    test('returns null for empty opportunity list', () => {
      const best = detector.findBestOpportunity([]);
      
      expect(best).toBeNull();
    });

    test('filters out opportunities below minimum profit threshold', () => {
      const opportunities = [
        { type: 'DEX_TO_DEX', profitPercent: 0.1 },
        { type: 'TRIANGULAR', profitPercent: 0.2, profit: 0.001 }
      ];

      const best = detector.findBestOpportunity(opportunities);
      
      expect(best).toBeNull();
    });
  });

  describe('validateOpportunity', () => {
    test('validates DEX-to-DEX opportunity with sufficient liquidity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        buyDexData: { reserve0: 100 },
        sellDexData: { reserve0: 100 }
      };

      const validation = detector.validateOpportunity(opportunity);
      
      expect(validation.valid).toBe(true);
    });

    test('rejects DEX-to-DEX opportunity with insufficient liquidity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        buyDexData: { reserve0: 0.5 },
        sellDexData: { reserve0: 0.5 }
      };

      const validation = detector.validateOpportunity(opportunity);
      
      expect(validation.valid).toBe(false);
      expect(validation.reason).toBe('Insufficient liquidity');
    });

    test('validates triangular arbitrage opportunity', () => {
      const opportunity = {
        type: 'TRIANGULAR',
        path: ['WETH', 'USDT', 'DAI', 'WETH']
      };

      const validation = detector.validateOpportunity(opportunity);
      
      expect(validation.valid).toBe(true);
    });
  });
});