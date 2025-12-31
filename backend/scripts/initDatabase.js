// Database Initialization Script
// Creates PostgreSQL database schema and sets up BrewMaster Coffee Shop

const fs = require('fs');
const path = require('path');
require('dotenv').config();
const database = require('../database/connection');

async function initializeDatabase() {
  try {
    console.log('🚀 Initializing BrewMaster Coffee Shop Database...\n');

    // Initialize database connection
    await database.initialize();
    
    // Read schema file
    const schemaPath = path.join(__dirname, '../../database/schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');

    console.log('📋 Reading database schema...');
    
    // Split schema into individual statements
    const statements = schemaSql
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0);

    console.log(`📝 Found ${statements.length} SQL statements to execute`);

    // Execute each statement
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      
      try {
        await database.query(statement);
        console.log(`✅ Statement ${i + 1}/${statements.length} executed successfully`);
      } catch (error) {
        // Skip errors for statements that might already exist (like extensions)
        if (error.message.includes('already exists') || 
            error.message.includes('duplicate key') ||
            error.code === '42710') {
          console.log(`⚠️  Statement ${i + 1} skipped (already exists): ${error.message.split('\n')[0]}`);
        } else {
          console.error(`❌ Statement ${i + 1} failed:`, error.message);
          throw error;
        }
      }
    }

    console.log('\n🎉 Database schema created successfully!');
    console.log('✨ BrewMaster Coffee Shop database is ready for use\n');

    return true;

  } catch (error) {
    console.error('💥 Database initialization failed:', error.message);
    console.error('\n🔧 Troubleshooting tips:');
    console.error('1. Make sure PostgreSQL is running');
    console.error('2. Check your database credentials in .env file');
    console.error('3. Ensure the database exists: CREATE DATABASE brewmaster_db;');
    console.error('4. Verify user permissions for the database');
    process.exit(1);
  }
}

// Create default directories
function createDirectories() {
  const directories = [
    'uploads',
    'uploads/products',
    'logs',
    'backups'
  ];

  directories.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`📁 Created directory: ${dir}`);
    }
  });
}

// Create default .env file if it doesn't exist
function createEnvFile() {
  const envPath = path.join(__dirname, '../.env');
  if (!fs.existsSync(envPath)) {
    const envExamplePath = path.join(__dirname, '../.env.example');
    if (fs.existsSync(envExamplePath)) {
      fs.copyFileSync(envExamplePath, envPath);
      console.log('📄 Created .env file from .env.example');
      console.log('⚠️  Please update the .env file with your database credentials');
    }
  }
}

// Main execution
async function main() {
  try {
    console.log('='.repeat(60));
    console.log('    BrewMaster Coffee Shop Database Setup');
    console.log('='.repeat(60));
    console.log();

    // Create necessary directories
    createDirectories();
    console.log();

    // Create .env file if needed
    createEnvFile();
    console.log();

    // Initialize database
    await initializeDatabase();
    
    console.log('='.repeat(60));
    console.log('    Setup Complete! Next Steps:');
    console.log('='.repeat(60));
    console.log('1. Update your .env file with database credentials');
    console.log('2. Run: npm run seed-db (to populate with sample data)');
    console.log('3. Run: npm start (to start the server)');
    console.log('4. Visit: http://localhost:3000/api (for API documentation)');
    console.log();

    process.exit(0);

  } catch (error) {
    console.error('\n💥 Setup failed:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { initializeDatabase, createDirectories, createEnvFile };