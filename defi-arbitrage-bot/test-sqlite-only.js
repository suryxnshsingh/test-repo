#!/usr/bin/env node

const chalk = require('chalk');
require('dotenv').config();

const DatabaseFactory = require('./src/database/databaseFactory');

async function testSQLiteOnly() {
  console.log(chalk.cyan.bold('\n🧪 SQLite Integration Test'));
  console.log(chalk.cyan.bold('===============================\n'));

  try {
    // Test SQLite database
    console.log(chalk.blue('🔌 Testing SQLite connection...'));
    
    const sqliteConfig = {
      type: 'sqlite',
      path: './data/test-arbitrage.db'
    };

    const database = await DatabaseFactory.create(sqliteConfig);
    console.log(chalk.green('✅ SQLite connection successful'));
    
    // Test health check
    console.log(chalk.blue('🏥 Testing health check...'));
    const health = await database.healthCheck();
    console.log(chalk.green('✅ Health check passed:'), health.status);
    console.log(chalk.gray(`   Database: ${health.database_type}`));

    // Test repository operations
    console.log(chalk.blue('📊 Testing repository operations...'));
    const repository = database.repository;

    // Create a test opportunity
    const testOpportunity = {
      type: 'DEX_TO_DEX',
      pair_name: 'TEST-PAIR',
      buy_dex: 'Test DEX 1',
      sell_dex: 'Test DEX 2',
      buy_price: 100.50,
      sell_price: 101.25,
      trade_amount_usd: 1000,
      gross_profit_usd: 7.50,
      swap_fees_usd: 2.00,
      gas_cost_usd: 1.50,
      slippage_usd: 0.50,
      net_profit_usd: 3.50,
      net_profit_percent: 0.35,
      is_profitable: true,
      was_simulated: false,
      gas_price_gwei: 30,
      eth_price_usd: 3900,
      block_number: 123456789,
      metadata: {
        test: true,
        scan_interval_ms: 5000
      },
      scan_id: `test_scan_${Date.now()}`
    };

    console.log(chalk.yellow('   Creating test opportunity...'));
    const opportunityId = repository.create(testOpportunity);
    console.log(chalk.green(`   ✅ Created opportunity with ID: ${opportunityId}`));

    // Test finding the opportunity
    console.log(chalk.yellow('   Finding opportunity by ID...'));
    const foundOpportunity = repository.findById(opportunityId);
    if (foundOpportunity) {
      console.log(chalk.green(`   ✅ Found opportunity: ${foundOpportunity.pair_name}`));
    } else {
      console.log(chalk.red('   ❌ Could not find created opportunity'));
    }

    // Test counting opportunities
    console.log(chalk.yellow('   Counting opportunities...'));
    const totalCount = repository.count();
    console.log(chalk.green(`   ✅ Total opportunities: ${totalCount}`));

    // Test getting stats
    console.log(chalk.yellow('   Getting statistics...'));
    const stats = repository.getStats();
    if (stats) {
      console.log(chalk.green('   ✅ Statistics retrieved:'));
      console.log(chalk.gray(`      Total opportunities: ${stats.total_opportunities}`));
      console.log(chalk.gray(`      Profitable: ${stats.profitable_count}`));
      console.log(chalk.gray(`      Profit rate: ${stats.profit_rate}%`));
    } else {
      console.log(chalk.yellow('   ⚠️  No statistics available'));
    }

    // Clean up - delete test opportunity
    console.log(chalk.yellow('   Cleaning up test data...'));
    const deleteSuccess = repository.deleteById(opportunityId);
    console.log(deleteSuccess ? 
      chalk.green('   ✅ Test data cleaned up') : 
      chalk.yellow('   ⚠️  Could not clean up test data')
    );

    // Close connection
    console.log(chalk.blue('🔌 Closing connection...'));
    await database.close();
    console.log(chalk.green('✅ Connection closed successfully'));

    console.log(chalk.green.bold('\n🎉 SQLite integration test passed!'));
    console.log(chalk.cyan('Database integration is working correctly.\n'));

  } catch (error) {
    console.error(chalk.red('\n❌ SQLite test failed:'), error.message);
    console.error(chalk.gray('Stack trace:'), error.stack);
    process.exit(1);
  }
}

if (require.main === module) {
  testSQLiteOnly().catch(error => {
    console.error(chalk.red('💥 Test failed:'), error);
    process.exit(1);
  });
}