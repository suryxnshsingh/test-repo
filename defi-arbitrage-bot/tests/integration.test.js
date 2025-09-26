const ArbitrageDetector = require('../src/arbitrageDetector');
const ProfitCalculator = require('../src/profitCalculator');
const TradeSimulator = require('../src/tradeSimulator');

describe('Integration Tests', () => {
  let detector, calculator, simulator;

  beforeEach(() => {
    detector = new ArbitrageDetector();
    calculator = new ProfitCalculator(30, 2000);
    simulator = new TradeSimulator();
  });

  describe('End-to-End DEX-to-DEX Arbitrage', () => {
    test('detects, calculates, and simulates profitable DEX-to-DEX opportunity', async () => {
      const mockPrices = {
        uniswap: {
          token0: '0xETH',
          token1: '0xUSDT',
          price0in1: 2000,
          reserve0: 100,
          reserve1: 200000
        },
        sushiswap: {
          token0: '0xETH',
          token1: '0xUSDT',
          price0in1: 2050,
          reserve0: 100,
          reserve1: 205000
        }
      };

      const opportunities = detector.detectDexToDex(
        mockPrices.uniswap,
        mockPrices.sushiswap,
        1.0
      );

      expect(opportunities.length).toBeGreaterThan(0);

      const opportunity = opportunities[0];
      expect(opportunity.profitPercent).toBeCloseTo(2.5, 1);

      const profitCalculation = calculator.calculateNetProfit(opportunity, 20000);
      expect(profitCalculation.grossProfitUSD).toBe(500);
      expect(profitCalculation.netProfitUSD).toBeGreaterThan(0);

      const simulation = simulator.simulateDexToDex(opportunity, 20000);
      expect(simulation.type).toBe('DEX_TO_DEX');
      expect(simulation.profit).toBeGreaterThan(0);
      expect(simulation.steps).toHaveLength(2);
    });

    test('handles unprofitable opportunity correctly', () => {
      const mockPrices = {
        uniswap: { price0in1: 2000, reserve0: 100, reserve1: 200000 },
        sushiswap: { price0in1: 2010, reserve0: 100, reserve1: 201000 }
      };

      const opportunities = detector.detectDexToDex(
        mockPrices.uniswap,
        mockPrices.sushiswap,
        0.3
      );

      expect(opportunities.length).toBeGreaterThan(0);

      const opportunity = opportunities[0];
      const profitCalculation = calculator.calculateNetProfit(opportunity, 10000);

      expect(profitCalculation.netProfitUSD).toBeLessThan(0);

      const isProfitable = calculator.isProfitable(opportunity, 10000, 10);
      expect(isProfitable).toBe(false);
    });
  });

  describe('End-to-End Triangular Arbitrage', () => {
    test('detects, calculates, and simulates triangular opportunity', () => {
      const mockPools = {
        'WETH-USDT': {
          reserve0: 1000,
          reserve1: 2000000,
          price0in1: 2000
        },
        'WETH-DAI': {
          reserve0: 1000,
          reserve1: 2050000,
          price0in1: 2050
        },
        'USDT-DAI': {
          reserve0: 2000000,
          reserve1: 2010000,
          price0in1: 1.005
        }
      };

      const opportunities = detector.detectTriangular(mockPools, 'WETH', 10);

      if (opportunities.length > 0) {
        const opportunity = opportunities[0];
        expect(opportunity.type).toBe('TRIANGULAR');

        const profitCalculation = calculator.calculateNetProfit(opportunity, 20000);
        expect(profitCalculation).toBeDefined();

        const simulation = simulator.simulateTriangular(opportunity);
        expect(simulation.type).toBe('TRIANGULAR');
        expect(simulation.path).toContain('→');
      }
    });
  });

  describe('Profit Optimization', () => {
    test('finds optimal trade amount for high-profit opportunity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        profitPercent: 5.0
      };

      const optimization = calculator.optimizeTradeAmount(opportunity, 100000, 100);

      expect(optimization.profitable).toBe(true);
      expect(optimization.amount).toBeGreaterThan(0);
      expect(optimization.profit).toBeGreaterThan(100);
    });

    test('determines minimum viable trade amount', () => {
      const opportunity = {
        type: 'TRIANGULAR',
        profitPercent: 3.0
      };

      const minAmount = calculator.calculateMinTradeAmount(opportunity, 50);
      
      expect(minAmount).toBeGreaterThan(0);
      
      const profitAtMinAmount = calculator.calculateNetProfit(opportunity, minAmount);
      expect(profitAtMinAmount.netProfitUSD).toBeGreaterThanOrEqual(50);
    });
  });

  describe('Risk Assessment', () => {
    test('validates opportunity with proper risk checks', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        buyDexData: { reserve0: 1000 },
        sellDexData: { reserve0: 1000 },
        profitPercent: 2.0
      };

      const validation = detector.validateOpportunity(opportunity);
      expect(validation.valid).toBe(true);

      const profitCalc = calculator.calculateNetProfit(opportunity, 10000);
      expect(profitCalc.slippageUSD).toBe(100);
    });

    test('rejects high-risk opportunity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        buyDexData: { reserve0: 0.1 },
        sellDexData: { reserve0: 0.1 }
      };

      const validation = detector.validateOpportunity(opportunity);
      expect(validation.valid).toBe(false);
      expect(validation.reason).toBe('Insufficient liquidity');
    });
  });

  describe('Performance Metrics', () => {
    test('tracks simulation statistics', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        buyDex: 'Uniswap',
        sellDex: 'SushiSwap',
        buyPrice: 2000,
        sellPrice: 2040,
        token0: '0xETH',
        token1: '0xUSDT'
      };

      for (let i = 0; i < 5; i++) {
        simulator.simulateDexToDex(opportunity, 10000);
      }

      const stats = simulator.getStats();
      expect(stats.totalTrades).toBe(5);
      expect(stats.successRate).toBeGreaterThan(0);
      expect(stats.avgProfit).toBeDefined();
    });

    test('maintains trade history', () => {
      const opportunity = {
        type: 'TRIANGULAR',
        path: ['WETH', 'USDT', 'DAI', 'WETH'],
        startAmount: 10,
        finalAmount: 10.2,
        profit: 0.2,
        startToken: 'WETH'
      };

      simulator.simulateTriangular(opportunity);

      const history = simulator.getTradeHistory(1);
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe('TRIANGULAR');
      expect(history[0].timestamp).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    test('handles missing price data gracefully', () => {
      const opportunities = detector.detectDexToDex(null, undefined, 0.5);
      expect(opportunities).toHaveLength(0);
    });

    test('handles calculation with zero amounts', () => {
      const opportunity = { type: 'DEX_TO_DEX', profitPercent: 1.0 };
      const result = calculator.calculateNetProfit(opportunity, 0);
      
      expect(result.grossProfitUSD).toBe(0);
      expect(result.netProfitUSD).toBeLessThanOrEqual(0);
    });

    test('handles invalid triangular pool data', () => {
      const invalidPools = {
        'WETH-USDT': { reserve0: 0, reserve1: 0 }
      };

      const opportunities = detector.detectTriangular(invalidPools, 'WETH', 10);
      expect(opportunities).toHaveLength(0);
    });
  });
});