const ProfitCalculator = require('../src/profitCalculator');

describe('ProfitCalculator', () => {
  let calculator;

  beforeEach(() => {
    calculator = new ProfitCalculator(30, 2000);
  });

  describe('calculateNetProfit', () => {
    test('calculates net profit correctly for DEX-to-DEX arbitrage', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        profitPercent: 1.0
      };
      
      const result = calculator.calculateNetProfit(opportunity, 10000);
      
      expect(result.grossProfitUSD).toBe(100);
      expect(result.swapFeesUSD).toBe(60);
      expect(result.gasCostUSD).toBe(18);
      expect(result.slippageUSD).toBe(100);
      expect(result.netProfitUSD).toBe(-78);
      expect(result.netProfitPercent).toBe(-0.78);
    });

    test('calculates net profit correctly for triangular arbitrage', () => {
      const opportunity = {
        type: 'TRIANGULAR',
        profitPercent: 2.0
      };
      
      const result = calculator.calculateNetProfit(opportunity, 10000);
      
      expect(result.grossProfitUSD).toBe(200);
      expect(result.swapFeesUSD).toBe(90);
      expect(result.gasCostUSD).toBe(24);
      expect(result.slippageUSD).toBe(100);
      expect(result.netProfitUSD).toBe(-14);
    });

    test('handles zero profit opportunity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        profitPercent: 0
      };
      
      const result = calculator.calculateNetProfit(opportunity, 10000);
      
      expect(result.grossProfitUSD).toBe(0);
      expect(result.netProfitUSD).toBeLessThan(0);
    });
  });

  describe('calculateMinTradeAmount', () => {
    test('calculates minimum trade amount for profitable opportunity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        profitPercent: 2.0
      };
      
      const minAmount = calculator.calculateMinTradeAmount(opportunity, 50);
      
      expect(minAmount).toBeGreaterThan(0);
      expect(typeof minAmount).toBe('number');
    });

    test('returns null for unprofitable opportunity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        profitPercent: 0.1
      };
      
      const minAmount = calculator.calculateMinTradeAmount(opportunity, 50);
      
      expect(minAmount).toBeNull();
    });
  });

  describe('isProfitable', () => {
    test('returns true for profitable opportunity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        profitPercent: 3.0
      };
      
      const isProfitable = calculator.isProfitable(opportunity, 10000, 10);
      
      expect(isProfitable).toBe(true);
    });

    test('returns false for unprofitable opportunity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        profitPercent: 0.5
      };
      
      const isProfitable = calculator.isProfitable(opportunity, 10000, 10);
      
      expect(isProfitable).toBe(false);
    });
  });

  describe('optimizeTradeAmount', () => {
    test('finds optimal trade amount for profitable opportunity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        profitPercent: 5.0
      };
      
      const result = calculator.optimizeTradeAmount(opportunity, 50000, 100);
      
      expect(result.profitable).toBe(true);
      expect(result.amount).toBeGreaterThan(0);
      expect(result.profit).toBeGreaterThan(100);
    });

    test('returns zero amounts for unprofitable opportunity', () => {
      const opportunity = {
        type: 'DEX_TO_DEX',
        profitPercent: 0.1
      };
      
      const result = calculator.optimizeTradeAmount(opportunity, 50000, 100);
      
      expect(result.profitable).toBe(false);
      expect(result.amount).toBe(0);
      expect(result.profit).toBe(0);
    });
  });

  describe('estimateGasCost', () => {
    test('estimates gas cost for different transaction types', () => {
      const swapCost = calculator.estimateGasCost('swap');
      const triangularCost = calculator.estimateGasCost('triangular');
      const dexToDexCost = calculator.estimateGasCost('dexToDex');
      
      expect(swapCost.gasCostUSD).toBeGreaterThan(0);
      expect(triangularCost.gasCostUSD).toBeGreaterThan(swapCost.gasCostUSD);
      expect(dexToDexCost.gasCostUSD).toBeGreaterThan(swapCost.gasCostUSD);
      expect(dexToDexCost.gasCostUSD).toBeLessThan(triangularCost.gasCostUSD);
    });

    test('includes all required properties in gas estimate', () => {
      const estimate = calculator.estimateGasCost('swap');
      
      expect(estimate).toHaveProperty('gasUnits');
      expect(estimate).toHaveProperty('gasCostETH');
      expect(estimate).toHaveProperty('gasCostUSD');
      expect(typeof estimate.gasUnits).toBe('number');
      expect(typeof estimate.gasCostETH).toBe('number');
      expect(typeof estimate.gasCostUSD).toBe('number');
    });
  });

  describe('updateGasPrice and updateEthPrice', () => {
    test('updates gas price correctly', () => {
      const initialEstimate = calculator.estimateGasCost('swap');
      calculator.updateGasPrice(60);
      const updatedEstimate = calculator.estimateGasCost('swap');
      
      expect(updatedEstimate.gasCostUSD).toBeGreaterThan(initialEstimate.gasCostUSD);
    });

    test('updates ETH price correctly', () => {
      const initialEstimate = calculator.estimateGasCost('swap');
      calculator.updateEthPrice(4000);
      const updatedEstimate = calculator.estimateGasCost('swap');
      
      expect(updatedEstimate.gasCostUSD).toBeGreaterThan(initialEstimate.gasCostUSD);
    });
  });
});