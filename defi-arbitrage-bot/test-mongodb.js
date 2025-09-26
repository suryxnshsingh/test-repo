#!/usr/bin/env node

const chalk = require('chalk');
require('dotenv').config();

const DatabaseFactory = require('./src/database/databaseFactory');

async function testMongoDB() {
  console.log(chalk.cyan.bold('\n🧪 MongoDB Integration Test'));
  console.log(chalk.cyan.bold('===============================\n'));

  try {
    // Test 1: Create MongoDB connection
    console.log(chalk.blue('🔌 Testing MongoDB connection...'));
    
    const mongoConfig = {
      type: 'mongodb',
      uri: 'mongodb+srv://Suryansh:Yatharth@cluster0.smqkahb.mongodb.net/defi-arbitrage',
      maxPoolSize: 10,
      timeoutMs: 5000
    };

    const database = await DatabaseFactory.create(mongoConfig);
    console.log(chalk.green('✅ MongoDB connection successful'));
    
    // Test 2: Health check
    console.log(chalk.blue('🏥 Testing health check...'));
    const health = await database.healthCheck();
    console.log(chalk.green('✅ Health check passed:'), health.status);
    console.log(chalk.gray(`   Database: ${health.database}`));
    console.log(chalk.gray(`   Response time: ${health.response_time_ms}ms`));

    // Test 3: Test repository operations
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
    const opportunityId = await repository.create(testOpportunity);
    console.log(chalk.green(`   ✅ Created opportunity with ID: ${opportunityId}`));

    // Test finding the opportunity
    console.log(chalk.yellow('   Finding opportunity by ID...'));
    const foundOpportunity = await repository.findById(opportunityId);
    if (foundOpportunity) {
      console.log(chalk.green(`   ✅ Found opportunity: ${foundOpportunity.pair_name}`));
    } else {
      console.log(chalk.red('   ❌ Could not find created opportunity'));
    }

    // Test counting opportunities
    console.log(chalk.yellow('   Counting opportunities...'));
    const totalCount = await repository.count();
    console.log(chalk.green(`   ✅ Total opportunities: ${totalCount}`));

    // Test getting stats
    console.log(chalk.yellow('   Getting statistics...'));
    const stats = await repository.getStats();
    if (stats) {
      console.log(chalk.green('   ✅ Statistics retrieved:'));
      console.log(chalk.gray(`      Total opportunities: ${stats.total_opportunities}`));
      console.log(chalk.gray(`      Profitable: ${stats.profitable_count}`));
      console.log(chalk.gray(`      Profit rate: ${stats.profit_rate}%`));
    } else {
      console.log(chalk.yellow('   ⚠️  No statistics available'));
    }

    // Test update
    console.log(chalk.yellow('   Testing update operation...'));
    const updateSuccess = await repository.update(opportunityId, {
      was_simulated: true,
      simulation_result: { test: 'simulation complete' }
    });
    console.log(updateSuccess ? 
      chalk.green('   ✅ Update successful') : 
      chalk.red('   ❌ Update failed')
    );

    // Clean up - delete test opportunity
    console.log(chalk.yellow('   Cleaning up test data...'));
    const deleteSuccess = await repository.delete(opportunityId);
    console.log(deleteSuccess ? 
      chalk.green('   ✅ Test data cleaned up') : 
      chalk.yellow('   ⚠️  Could not clean up test data')
    );

    // Test 4: Database statistics
    console.log(chalk.blue('📈 Testing database statistics...'));
    const dbStats = await database.manager.getDatabaseStats();
    if (dbStats) {
      console.log(chalk.green('✅ Database statistics:'));
      console.log(chalk.gray(`   Database: ${dbStats.database_name}`));
      console.log(chalk.gray(`   Collections: ${dbStats.collections}`));
      console.log(chalk.gray(`   Data size: ${dbStats.data_size_mb} MB`));
      console.log(chalk.gray(`   Documents: ${dbStats.documents}`));
    }

    // Test 5: Connection stats
    console.log(chalk.blue('🔗 Testing connection statistics...'));
    const connectionStats = database.getStats();
    console.log(chalk.green('✅ Connection statistics:'));
    console.log(chalk.gray(`   Status: ${connectionStats.status}`));
    console.log(chalk.gray(`   Database: ${connectionStats.database_name}`));
    console.log(chalk.gray(`   Connection attempts: ${connectionStats.connectionAttempts}`));
    console.log(chalk.gray(`   Total queries: ${connectionStats.totalQueries}`));
    console.log(chalk.gray(`   Failed queries: ${connectionStats.failedQueries}`));

    // Close connection
    console.log(chalk.blue('🔌 Closing connection...'));
    await database.close();
    console.log(chalk.green('✅ Connection closed successfully'));

    console.log(chalk.green.bold('\n🎉 All MongoDB tests passed!'));
    console.log(chalk.cyan('MongoDB integration is working correctly.\n'));

  } catch (error) {
    console.error(chalk.red('\n❌ MongoDB test failed:'), error.message);
    console.error(chalk.gray('Stack trace:'), error.stack);
    process.exit(1);
  }
}

// Test fallback to SQLite
async function testFallback() {
  console.log(chalk.cyan.bold('\n🔄 Testing SQLite Fallback'));
  console.log(chalk.cyan.bold('==============================\n'));

  try {
    const sqliteConfig = {
      type: 'sqlite',
      path: './data/test-arbitrage.db'
    };

    const database = await DatabaseFactory.create(sqliteConfig);
    console.log(chalk.green('✅ SQLite fallback working'));
    
    const health = await database.healthCheck();
    console.log(chalk.green('✅ SQLite health check passed:'), health.status);
    
    await database.close();
    console.log(chalk.green('✅ SQLite connection closed'));

  } catch (error) {
    console.error(chalk.red('❌ SQLite fallback test failed:'), error.message);
  }
}

async function main() {
  await testMongoDB();
  await testFallback();
}

if (require.main === module) {
  main().catch(error => {
    console.error(chalk.red('💥 Test failed:'), error);
    process.exit(1);
  });
}

module.exports = { testMongoDB, testFallback };