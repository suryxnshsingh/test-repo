const chalk = require('chalk');
const { ethers } = require('ethers');

class EnhancedTradeSimulator {
  constructor() {
    this.simulationResults = [];
    this.gasEstimates = {
      DEX_TO_DEX: 250000,
      TRIANGULAR: 450000,
      APPROVAL: 50000
    };
    this.ethPrice = 3900; // Current ETH price for gas cost calculations
  }

  // Enhanced Trade Execution Simulation
  async simulateFullTradeExecution(opportunity, tradeAmount, gasPrice = 30) {
    const timestamp = new Date().toISOString();
    const simulationId = Math.random().toString(36).substr(2, 9);
    
    console.log(chalk.blue.bold(`\n🎬 ENHANCED TRADE EXECUTION SIMULATION`));
    console.log(chalk.blue(`════════════════════════════════════════════════`));
    console.log(chalk.cyan(`🆔 Simulation ID: ${simulationId}`));
    console.log(chalk.cyan(`⏰ Timestamp: ${timestamp}`));
    console.log(chalk.cyan(`💰 Trade Amount: $${tradeAmount.toLocaleString()}`));
    console.log(chalk.cyan(`⛽ Gas Price: ${gasPrice} gwei`));
    
    const simulation = {
      id: simulationId,
      timestamp,
      type: opportunity.type,
      tradeAmount,
      steps: [],
      gasEstimates: [],
      totalGasUsed: 0,
      totalGasCost: 0,
      priceImpacts: [],
      slippageTolerance: 0.5,
      success: true,
      errors: [],
      executionTime: 0
    };

    const startTime = Date.now();

    try {
      if (opportunity.type === 'DEX_TO_DEX') {
        await this.simulateDexToDexExecution(opportunity, tradeAmount, gasPrice, simulation);
      } else if (opportunity.type === 'TRIANGULAR') {
        await this.simulateTriangularExecution(opportunity, tradeAmount, gasPrice, simulation);
      }

      simulation.executionTime = Date.now() - startTime;
      this.displayEnhancedSimulation(simulation, opportunity);
      this.simulationResults.push(simulation);
      
    } catch (error) {
      simulation.success = false;
      simulation.errors.push(error.message);
      console.log(chalk.red(`❌ Simulation failed: ${error.message}`));
    }

    return simulation;
  }

  async simulateDexToDexExecution(opportunity, tradeAmount, gasPrice, simulation) {
    const { buyDex, sellDex, buyDexData, sellDexData, token0, buyPrice, sellPrice } = opportunity;
    
    console.log(chalk.yellow(`\n🔄 Simulating DEX-to-DEX Arbitrage`));
    console.log(chalk.gray(`   Buy on ${buyDex}, Sell on ${sellDex}`));
    console.log(chalk.gray(`   Token: ${token0 || 'Unknown'}`));
    
    // Step 1: Token Approval Simulation
    await this.simulateStep(simulation, 1, 'Token Approval', 
      `Approve ${token0} spending on ${buyDex}`, 
      this.gasEstimates.APPROVAL, gasPrice);
    
    // Step 2: Buy Trade Simulation
    const buyAmount = tradeAmount / buyPrice;
    const buyPriceImpact = this.calculatePriceImpact(buyAmount, buyDexData?.reserve0 || 1000000);
    
    await this.simulateStep(simulation, 2, 'Buy Trade',
      `Buy ${buyAmount.toFixed(6)} ${token0} on ${buyDex} for $${tradeAmount.toLocaleString()}`,
      this.gasEstimates.DEX_TO_DEX, gasPrice, {
        amountIn: tradeAmount,
        amountOut: buyAmount,
        priceImpact: buyPriceImpact,
        price: buyPrice
      });
    
    // Step 3: Sell Trade Simulation  
    const sellAmount = buyAmount * sellPrice;
    const sellPriceImpact = this.calculatePriceImpact(buyAmount, sellDexData?.reserve0 || 1000000);
    
    await this.simulateStep(simulation, 3, 'Sell Trade',
      `Sell ${buyAmount.toFixed(6)} ${token0} on ${sellDex} for $${sellAmount.toFixed(2)}`,
      this.gasEstimates.DEX_TO_DEX, gasPrice, {
        amountIn: buyAmount,
        amountOut: sellAmount,
        priceImpact: sellPriceImpact,
        price: sellPrice
      });
    
    // Calculate final results
    const finalProfit = sellAmount - tradeAmount - simulation.totalGasCost;
    simulation.finalAmount = sellAmount;
    simulation.netProfit = finalProfit;
    simulation.profitPercent = (finalProfit / tradeAmount) * 100;
    
    console.log(chalk.yellow(`\n📊 Execution Summary:`));
    console.log(chalk.white(`   Initial: $${tradeAmount.toLocaleString()}`));
    console.log(chalk.white(`   Final: $${sellAmount.toFixed(2)}`));
    console.log(chalk.white(`   Total Gas: ${simulation.totalGasUsed.toLocaleString()} units`));
    console.log(chalk.white(`   Gas Cost: $${simulation.totalGasCost.toFixed(4)}`));
    const profitColor = finalProfit > 0 ? chalk.green : chalk.red;
    console.log(profitColor(`   Net Profit: ${finalProfit > 0 ? '+' : ''}$${finalProfit.toFixed(2)} (${simulation.profitPercent.toFixed(2)}%)`));
  }

  async simulateTriangularExecution(opportunity, tradeAmount, gasPrice, simulation) {
    const { path, startToken, startAmount } = opportunity;
    
    console.log(chalk.yellow(`\n🔺 Simulating Triangular Arbitrage`));
    console.log(chalk.gray(`   Path: ${path ? path.join(' → ') : 'Unknown Path'}`));
    console.log(chalk.gray(`   Start Token: ${startToken}`));
    
    let currentAmount = startAmount || tradeAmount;
    let stepNumber = 1;
    
    // Initial approval
    await this.simulateStep(simulation, stepNumber++, 'Token Approval',
      `Approve ${startToken} spending`,
      this.gasEstimates.APPROVAL, gasPrice);
    
    // Simulate each swap in the triangular path
    const pathArray = path || [startToken, 'USDT', 'USDC', startToken];
    for (let i = 0; i < pathArray.length - 1; i++) {
      const fromToken = pathArray[i];
      const toToken = pathArray[i + 1];
      const swapAmount = currentAmount * 0.997; // Account for 0.3% fee
      const priceImpact = Math.random() * 0.8 + 0.1; // 0.1% to 0.9% price impact
      
      await this.simulateStep(simulation, stepNumber++, 'Swap',
        `Swap ${currentAmount.toFixed(6)} ${fromToken} → ${swapAmount.toFixed(6)} ${toToken}`,
        Math.floor(this.gasEstimates.TRIANGULAR / 3), gasPrice, {
          amountIn: currentAmount,
          amountOut: swapAmount,
          priceImpact: priceImpact,
          fromToken,
          toToken
        });
      
      currentAmount = swapAmount;
    }
    
    const finalProfit = currentAmount - tradeAmount - simulation.totalGasCost;
    simulation.finalAmount = currentAmount;
    simulation.netProfit = finalProfit;
    simulation.profitPercent = (finalProfit / tradeAmount) * 100;
    
    console.log(chalk.yellow(`\n📊 Execution Summary:`));
    console.log(chalk.white(`   Initial: ${tradeAmount.toFixed(6)} ${startToken}`));
    console.log(chalk.white(`   Final: ${currentAmount.toFixed(6)} ${startToken}`));
    console.log(chalk.white(`   Total Gas: ${simulation.totalGasUsed.toLocaleString()} units`));
    console.log(chalk.white(`   Gas Cost: $${simulation.totalGasCost.toFixed(4)}`));
    const profitColor = finalProfit > 0 ? chalk.green : chalk.red;
    console.log(profitColor(`   Net Profit: ${finalProfit > 0 ? '+' : ''}$${finalProfit.toFixed(2)} (${simulation.profitPercent.toFixed(2)}%)`));
  }

  async simulateStep(simulation, stepNumber, action, description, gasEstimate, gasPrice, additionalData = {}) {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, Math.random() * 200 + 100));
    
    const step = {
      step: stepNumber,
      action,
      description,
      gasEstimate,
      gasCost: this.calculateGasCost(gasEstimate, gasPrice),
      status: 'simulated',
      timestamp: new Date().toISOString(),
      ...additionalData
    };
    
    simulation.steps.push(step);
    simulation.totalGasUsed += gasEstimate;
    simulation.totalGasCost += step.gasCost;
    
    if (additionalData.priceImpact) {
      simulation.priceImpacts.push({ 
        step: stepNumber, 
        impact: additionalData.priceImpact 
      });
    }
    
    console.log(chalk.green(`   ✅ Step ${stepNumber}: ${action}`));
    console.log(chalk.gray(`      📝 ${description}`));
    if (additionalData.priceImpact) {
      console.log(chalk.gray(`      📈 Price Impact: ${additionalData.priceImpact.toFixed(4)}%`));
    }
    console.log(chalk.gray(`      ⛽ Gas: ${gasEstimate.toLocaleString()} units | Cost: $${step.gasCost.toFixed(4)}`));
    
    return step;
  }

  displayEnhancedSimulation(simulation, opportunity) {
    console.log(chalk.blue.bold(`\n🎯 DETAILED SIMULATION RESULTS`));
    console.log(chalk.blue(`════════════════════════════════════════════════`));
    
    const statusEmoji = simulation.success ? '✅' : '❌';
    const statusText = simulation.success ? 'SUCCESS' : 'FAILED';
    const statusColor = simulation.success ? chalk.green : chalk.red;
    
    console.log(statusColor(`${statusEmoji} Simulation Status: ${statusText}`));
    console.log(chalk.cyan(`🆔 ID: ${simulation.id}`));
    console.log(chalk.cyan(`📝 Type: ${simulation.type}`));
    console.log(chalk.cyan(`⏱️  Duration: ${(simulation.executionTime / 1000).toFixed(2)} seconds`));
    
    if (simulation.success) {
      console.log(chalk.yellow(`\n📈 Performance Metrics:`));
      console.log(chalk.white(`   💰 Trade Amount: $${simulation.tradeAmount.toLocaleString()}`));
      console.log(chalk.white(`   💸 Final Amount: $${simulation.finalAmount.toFixed(2)}`));
      console.log(chalk.white(`   ⛽ Total Gas Used: ${simulation.totalGasUsed.toLocaleString()} units`));
      console.log(chalk.white(`   💵 Total Gas Cost: $${simulation.totalGasCost.toFixed(4)}`));
      
      if (simulation.priceImpacts.length > 0) {
        const avgPriceImpact = simulation.priceImpacts.reduce((sum, p) => sum + p.impact, 0) / simulation.priceImpacts.length;
        console.log(chalk.white(`   📊 Avg Price Impact: ${avgPriceImpact.toFixed(4)}%`));
      }
      
      const profitColor = simulation.netProfit > 0 ? chalk.green : chalk.red;
      console.log(profitColor(`   🎯 Net Profit: ${simulation.netProfit > 0 ? '+' : ''}$${simulation.netProfit.toFixed(2)} (${simulation.profitPercent.toFixed(2)}%)`));
      
      console.log(chalk.yellow(`\n🔄 Execution Timeline:`));
      simulation.steps.forEach((step) => {
        const stepTime = new Date(step.timestamp).toLocaleTimeString();
        console.log(chalk.gray(`   ${step.step}. [${stepTime}] ${step.action}: ${step.description}`));
        console.log(chalk.gray(`      💰 Gas Cost: $${step.gasCost.toFixed(4)}`));
      });
      
      // Risk Assessment
      console.log(chalk.yellow(`\n⚠️  Risk Assessment:`));
      const totalPriceImpact = simulation.priceImpacts.reduce((sum, p) => sum + p.impact, 0);
      const riskLevel = totalPriceImpact > 2 ? 'HIGH' : totalPriceImpact > 1 ? 'MEDIUM' : 'LOW';
      const riskColor = riskLevel === 'HIGH' ? chalk.red : riskLevel === 'MEDIUM' ? chalk.yellow : chalk.green;
      console.log(riskColor(`   📊 Total Price Impact: ${totalPriceImpact.toFixed(2)}% (${riskLevel} RISK)`));
      console.log(chalk.gray(`   ⏱️  Execution Time: ${(simulation.executionTime / 1000).toFixed(2)}s`));
      console.log(chalk.gray(`   🎯 Slippage Tolerance: ${simulation.slippageTolerance}%`));
      
      if (simulation.netProfit > 0) {
        console.log(chalk.green.bold(`\n🚀 SIMULATION INDICATES PROFITABLE TRADE!`));
        console.log(chalk.green(`💡 This trade would be executed in live mode`));
        console.log(chalk.green(`📈 Expected ROI: ${simulation.profitPercent.toFixed(2)}%`));
      } else {
        console.log(chalk.yellow(`\n⚠️  Simulation shows trade would not be profitable after gas costs`));
        console.log(chalk.yellow(`💡 Consider waiting for better market conditions`));
      }
    } else {
      console.log(chalk.red(`\n❌ Simulation Errors:`));
      simulation.errors.forEach(error => {
        console.log(chalk.red(`   • ${error}`));
      });
    }
    
    console.log(chalk.blue(`════════════════════════════════════════════════\n`));
  }

  calculateGasCost(gasUnits, gasPriceGwei) {
    const gasPriceWei = ethers.parseUnits(gasPriceGwei.toString(), 'gwei');
    const totalCostWei = BigInt(gasUnits) * gasPriceWei;
    const totalCostEth = parseFloat(ethers.formatEther(totalCostWei));
    return totalCostEth * this.ethPrice;
  }

  calculatePriceImpact(tradeAmount, poolReserve) {
    if (!poolReserve || poolReserve === 0) return 0.1; // Default 0.1% if no data
    return Math.min((tradeAmount / poolReserve) * 100, 5); // Cap at 5%
  }

  getSimulationHistory(limit = 5) {
    return this.simulationResults.slice(-limit);
  }

  getSimulationStats() {
    if (this.simulationResults.length === 0) {
      return { total: 0, successful: 0, successRate: 0, avgProfit: 0 };
    }

    const successful = this.simulationResults.filter(s => s.success && s.netProfit > 0);
    const totalProfit = successful.reduce((sum, s) => sum + s.netProfit, 0);
    
    return {
      total: this.simulationResults.length,
      successful: successful.length,
      successRate: (successful.length / this.simulationResults.length) * 100,
      avgProfit: successful.length > 0 ? totalProfit / successful.length : 0,
      totalProfit,
      avgGasCost: this.simulationResults.reduce((sum, s) => sum + s.totalGasCost, 0) / this.simulationResults.length || 0
    };
  }

  displaySimulationStats() {
    const stats = this.getSimulationStats();
    
    console.log(chalk.cyan.bold(`\n📊 SIMULATION STATISTICS`));
    console.log(chalk.cyan(`════════════════════════`));
    console.log(chalk.white(`Total Simulations: ${stats.total}`));
    console.log(chalk.white(`Successful: ${stats.successful} (${stats.successRate.toFixed(1)}%)`));
    console.log(chalk.white(`Average Profit: $${stats.avgProfit.toFixed(2)}`));
    console.log(chalk.white(`Total Profit: $${stats.totalProfit.toFixed(2)}`));
    console.log(chalk.white(`Average Gas Cost: $${stats.avgGasCost.toFixed(4)}`));
    console.log(chalk.cyan(`════════════════════════\n`));
  }
}

module.exports = EnhancedTradeSimulator;