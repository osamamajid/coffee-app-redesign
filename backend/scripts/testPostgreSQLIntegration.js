const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
require('dotenv').config();

// Test configuration
const TEST_CONFIG = {
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'coffee_shop_db',
    user: process.env.DB_USER || 'coffee_user',
    password: process.env.DB_PASSWORD || 'coffee_password',
  },
  server: {
    port: process.env.PORT || 3000,
    baseUrl: 'http://localhost:3000'
  }
};

class PostgreSQLIntegrationTester {
  constructor() {
    this.pool = new Pool(TEST_CONFIG.database);
    this.testResults = [];
    this.failedTests = [];
  }

  async runAllTests() {
    console.log('🧪 Starting PostgreSQL Integration Tests...\n');
    
    try {
      await this.testDatabaseConnection();
      await this.testSchemaCreation();
      await this.testDataOperations();
      await this.testBackupRestore();
      await this.testAPIEndpoints();
      await this.testFlutterIntegration();
      
      this.printResults();
    } catch (error) {
      console.error('💥 Test suite failed:', error);
      process.exit(1);
    } finally {
      await this.pool.end();
    }
  }

  async testDatabaseConnection() {
    console.log('🔗 Testing Database Connection...');
    
    try {
      const client = await this.pool.connect();
      const result = await client.query('SELECT NOW() as current_time');
      client.release();
      
      this.logTest('Database Connection', true, `Connected at ${result.rows[0].current_time}`);
    } catch (error) {
      this.logTest('Database Connection', false, error.message);
      throw new Error('Database connection failed - cannot proceed with other tests');
    }
  }

  async testSchemaCreation() {
    console.log('📋 Testing Schema Creation...');
    
    try {
      // Check if tables exist
      const tablesQuery = `
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_type = 'BASE TABLE'
        ORDER BY table_name;
      `;
      
      const result = await this.pool.query(tablesQuery);
      const expectedTables = ['products', 'categories', 'orders', 'order_items', 'cart_items', 'users'];
      
      const existingTables = result.rows.map(row => row.table_name);
      const missingTables = expectedTables.filter(table => !existingTables.includes(table));
      
      if (missingTables.length > 0) {
        throw new Error(`Missing tables: ${missingTables.join(', ')}`);
      }
      
      this.logTest('Schema Creation', true, `All ${expectedTables.length} tables exist`);
    } catch (error) {
      this.logTest('Schema Creation', false, error.message);
      // Try to create schema
      try {
        await this.runInitScript();
        this.logTest('Schema Creation (Recovery)', true, 'Schema created successfully');
      } catch (initError) {
        this.logTest('Schema Creation (Recovery)', false, initError.message);
      }
    }
  }

  async testDataOperations() {
    console.log('📊 Testing Data Operations...');
    
    try {
      // Test INSERT
      const insertQuery = `
        INSERT INTO categories (name, description) 
        VALUES ($1, $2) 
        RETURNING id;
      `;
      
      const insertResult = await this.pool.query(insertQuery, ['Test Category', 'Test Description']);
      const categoryId = insertResult.rows[0].id;
      
      // Test SELECT
      const selectQuery = 'SELECT * FROM categories WHERE id = $1';
      const selectResult = await this.pool.query(selectQuery, [categoryId]);
      
      if (selectResult.rows.length === 0) {
        throw new Error('Inserted data not found');
      }
      
      // Test UPDATE
      const updateQuery = 'UPDATE categories SET description = $1 WHERE id = $2';
      await this.pool.query(updateQuery, ['Updated Description', categoryId]);
      
      // Test DELETE
      const deleteQuery = 'DELETE FROM categories WHERE id = $1';
      await this.pool.query(deleteQuery, [categoryId]);
      
      this.logTest('Data Operations (CRUD)', true, 'All CRUD operations successful');
    } catch (error) {
      this.logTest('Data Operations (CRUD)', false, error.message);
    }
  }

  async testBackupRestore() {
    console.log('💾 Testing Backup & Restore...');
    
    try {
      // Test backup creation
      const backupScript = path.join(__dirname, 'backupDatabase.js');
      const backupProcess = spawn('node', [backupScript], {
        stdio: 'pipe',
        cwd: path.join(__dirname, '..')
      });
      
      let backupOutput = '';
      backupProcess.stdout.on('data', (data) => {
        backupOutput += data.toString();
      });
      
      backupProcess.stderr.on('data', (data) => {
        console.warn('Backup stderr:', data.toString());
      });
      
      await new Promise((resolve, reject) => {
        backupProcess.on('close', (code) => {
          if (code === 0) {
            resolve();
          } else {
            reject(new Error(`Backup process exited with code ${code}`));
          }
        });
      });
      
      // Check if backup file was created
      const backupDir = path.join(__dirname, '..', 'backups');
      const backupFiles = fs.readdirSync(backupDir)
        .filter(file => file.startsWith('coffee_shop_backup_') && file.endsWith('.sql'));
      
      if (backupFiles.length === 0) {
        throw new Error('No backup files created');
      }
      
      this.logTest('Backup Creation', true, `Created ${backupFiles.length} backup file(s)`);
      
      // Test backup list functionality
      const restoreScript = path.join(__dirname, 'restoreDatabase.js');
      const listProcess = spawn('node', [restoreScript], {
        stdio: 'pipe',
        cwd: path.join(__dirname, '..')
      });
      
      let listOutput = '';
      listProcess.stdout.on('data', (data) => {
        listOutput += data.toString();
      });
      
      await new Promise((resolve) => {
        listProcess.on('close', () => resolve());
      });
      
      if (listOutput.includes('coffee_shop_backup_')) {
        this.logTest('Backup List Functionality', true, 'Backup listing works correctly');
      } else {
        this.logTest('Backup List Functionality', false, 'Backup listing failed');
      }
      
    } catch (error) {
      this.logTest('Backup & Restore', false, error.message);
    }
  }

  async testAPIEndpoints() {
    console.log('🌐 Testing API Endpoints...');
    
    const endpoints = [
      { method: 'GET', path: '/api/products', description: 'Get Products' },
      { method: 'GET', path: '/api/categories', description: 'Get Categories' },
      { method: 'GET', path: '/api/analytics/sales', description: 'Get Sales Analytics' },
    ];
    
    for (const endpoint of endpoints) {
      try {
        const response = await fetch(`${TEST_CONFIG.server.baseUrl}${endpoint.path}`);
        
        if (response.ok) {
          const data = await response.json();
          this.logTest(`API: ${endpoint.description}`, true, `Status: ${response.status}`);
        } else {
          this.logTest(`API: ${endpoint.description}`, false, `Status: ${response.status}`);
        }
      } catch (error) {
        this.logTest(`API: ${endpoint.description}`, false, error.message);
      }
    }
  }

  async testFlutterIntegration() {
    console.log('📱 Testing Flutter Integration...');
    
    try {
      // Test if Flutter models can be imported and used
      const coffeeItemPath = path.join(__dirname, '..', '..', 'lib', 'model', 'coffee_item.dart');
      const productManagerPath = path.join(__dirname, '..', '..', 'lib', 'model', 'product_manager.dart');
      const cartManagerPath = path.join(__dirname, '..', '..', 'lib', 'model', 'cart_manager.dart');
      
      const filesExist = [
        { name: 'CoffeeItem Model', path: coffeeItemPath },
        { name: 'ProductManager', path: productManagerPath },
        { name: 'CartManager', path: cartManagerPath },
      ];
      
      for (const file of filesExist) {
        if (fs.existsSync(file.path)) {
          this.logTest(`Flutter Model: ${file.name}`, true, 'File exists and is accessible');
        } else {
          this.logTest(`Flutter Model: ${file.name}`, false, 'File not found');
        }
      }
      
      // Check if models contain expected PostgreSQL integration
      const productManagerContent = fs.readFileSync(productManagerPath, 'utf8');
      if (productManagerContent.includes('http') && productManagerContent.includes('localhost:3000')) {
        this.logTest('Flutter API Integration', true, 'ProductManager contains API calls');
      } else {
        this.logTest('Flutter API Integration', false, 'ProductManager missing API integration');
      }
      
    } catch (error) {
      this.logTest('Flutter Integration', false, error.message);
    }
  }

  async runInitScript() {
    const initScript = path.join(__dirname, 'initDatabase.js');
    return new Promise((resolve, reject) => {
      const initProcess = spawn('node', [initScript], {
        stdio: 'pipe',
        cwd: path.join(__dirname, '..')
      });
      
      initProcess.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Init script failed with code ${code}`));
        }
      });
    });
  }

  logTest(testName, passed, message) {
    const result = { testName, passed, message };
    this.testResults.push(result);
    
    if (passed) {
      console.log(`✅ ${testName}: ${message}`);
    } else {
      console.log(`❌ ${testName}: ${message}`);
      this.failedTests.push(result);
    }
  }

  printResults() {
    console.log('\n📊 Test Results Summary');
    console.log('='.repeat(50));
    
    const totalTests = this.testResults.length;
    const passedTests = this.testResults.filter(t => t.passed).length;
    const failedTests = totalTests - passedTests;
    
    console.log(`Total Tests: ${totalTests}`);
    console.log(`✅ Passed: ${passedTests}`);
    console.log(`❌ Failed: ${failedTests}`);
    console.log(`📈 Success Rate: ${((passedTests / totalTests) * 100).toFixed(1)}%`);
    
    if (this.failedTests.length > 0) {
      console.log('\n🔍 Failed Tests Details:');
      this.failedTests.forEach(test => {
        console.log(`❌ ${test.testName}: ${test.message}`);
      });
    }
    
    console.log('\n' + '='.repeat(50));
    
    if (failedTests === 0) {
      console.log('🎉 All tests passed! PostgreSQL integration is working correctly.');
    } else {
      console.log('⚠️  Some tests failed. Please check the failed tests above.');
    }
  }
}

// Main execution
async function main() {
  const tester = new PostgreSQLIntegrationTester();
  
  try {
    await tester.runAllTests();
    console.log('\n✨ PostgreSQL Integration Test Suite Completed');
    process.exit(0);
  } catch (error) {
    console.error('\n💥 Test Suite Execution Failed:', error);
    process.exit(1);
  }
}

// Check if fetch is available (Node.js 18+)
if (typeof fetch === 'undefined') {
  global.fetch = require('node-fetch');
}

if (require.main === module) {
  main();
}

module.exports = PostgreSQLIntegrationTester;