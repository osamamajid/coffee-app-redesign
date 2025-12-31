const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Load environment variables
require('dotenv').config();

class DatabaseConnection {
  constructor() {
    this.pool = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 5000; // 5 seconds
  }

  // Initialize database connection pool
  async initialize() {
    try {
      // Database configuration
      const config = {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        database: process.env.DB_NAME || 'brewmaster_db',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || '',
        
        // Connection Pool Settings
        max: 20, // Maximum number of clients in the pool
        idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
        connectionTimeoutMillis: 2000, // Return an error after 2 seconds if connection could not be established
        ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
        
        // Additional settings for better performance
        application_name: 'BrewMaster Backend',
        statement_timeout: 30000, // 30 seconds
        query_timeout: 30000, // 30 seconds
      };

      // Alternative: Use DATABASE_URL if provided
      if (process.env.DATABASE_URL) {
        config.connectionString = process.env.DATABASE_URL;
        delete config.host;
        delete config.port;
        delete config.database;
        delete config.user;
        delete config.password;
      }

      this.pool = new Pool(config);

      // Test the connection
      const client = await this.pool.connect();
      const result = await client.query('SELECT NOW()');
      client.release();
      
      console.log('✅ PostgreSQL Database connected successfully');
      console.log(`📅 Connected at: ${result.rows[0].now}`);
      console.log(`🔗 Database: ${config.database}`);
      console.log(`🖥️  Host: ${config.host}:${config.port}`);
      
      this.isConnected = true;
      this.reconnectAttempts = 0;
      
      // Set up event listeners
      this.setupEventListeners();
      
      // Run initial setup
      await this.runInitialSetup();
      
      return true;
      
    } catch (error) {
      console.error('❌ Database connection failed:', error.message);
      this.isConnected = false;
      
      if (this.reconnectAttempts < this.maxReconnectAttempts) {
        this.reconnectAttempts++;
        console.log(`🔄 Attempting to reconnect... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
        
        setTimeout(() => {
          this.initialize();
        }, this.reconnectDelay);
      } else {
        console.error('💥 Maximum reconnection attempts reached. Please check your database configuration.');
        process.exit(1);
      }
      
      throw error;
    }
  }

  // Set up event listeners for pool events
  setupEventListeners() {
    this.pool.on('connect', (client) => {
      console.log('🔗 New database client connected');
    });

    this.pool.on('acquire', (client) => {
      console.log('📋 Client acquired from pool');
    });

    this.pool.on('error', (err, client) => {
      console.error('💥 Unexpected error on idle client:', err);
      this.isConnected = false;
    });

    this.pool.on('remove', (client) => {
      console.log('🗑️  Client removed from pool');
    });
  }

  // Run initial database setup
  async runInitialSetup() {
    try {
      // Check if schema exists
      const schemaExists = await this.checkSchemaExists();
      
      if (!schemaExists) {
        console.log('📋 Database schema not found. Please run the schema setup first.');
        console.log('💡 Run: npm run init-db');
      }
      
      // Verify critical tables exist
      await this.verifyTables();
      
    } catch (error) {
      console.error('❌ Initial setup failed:', error.message);
    }
  }

  // Check if database schema exists
  async checkSchemaExists() {
    try {
      const result = await this.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_name = 'categories'
        );
      `);
      return result.rows[0].exists;
    } catch (error) {
      console.error('Error checking schema:', error.message);
      return false;
    }
  }

  // Verify critical tables exist
  async verifyTables() {
    const criticalTables = [
      'users', 'categories', 'products', 'orders', 
      'order_items', 'cart_items', 'system_settings'
    ];
    
    for (const table of criticalTables) {
      try {
        await this.query(`SELECT 1 FROM ${table} LIMIT 1`);
        console.log(`✅ Table '${table}' verified`);
      } catch (error) {
        console.warn(`⚠️  Table '${table}' not found or not accessible`);
      }
    }
  }

  // Execute a query with error handling
  async query(text, params = []) {
    const start = Date.now();
    
    try {
      if (!this.pool || !this.isConnected) {
        throw new Error('Database not connected');
      }

      const result = await this.pool.query(text, params);
      const duration = Date.now() - start;
      
      // Log slow queries (over 1 second)
      if (duration > 1000) {
        console.warn(`🐌 Slow query detected (${duration}ms): ${text.substring(0, 100)}...`);
      }
      
      return result;
      
    } catch (error) {
      console.error('💥 Database query error:', error.message);
      console.error('📝 Query:', text.substring(0, 200));
      console.error('📊 Parameters:', params);
      
      // Handle specific PostgreSQL errors
      if (error.code === 'ECONNREFUSED') {
        console.error('🔌 Connection refused. Is PostgreSQL running?');
        this.isConnected = false;
      } else if (error.code === 'ENOTFOUND') {
        console.error('🌐 Host not found. Check your database host configuration.');
        this.isConnected = false;
      } else if (error.code === '28P01') {
        console.error('🔑 Authentication failed. Check your database credentials.');
      } else if (error.code === '3D000') {
        console.error('🗄️  Database does not exist. Please create the database first.');
      }
      
      throw error;
    }
  }

  // Execute a transaction
  async transaction(callback) {
    const client = await this.pool.connect();
    
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // Health check
  async healthCheck() {
    try {
      const result = await this.query('SELECT 1 as health');
      return {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        responseTime: Date.now(),
        database: 'PostgreSQL',
        version: await this.getVersion()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: error.message,
        database: 'PostgreSQL'
      };
    }
  }

  // Get PostgreSQL version
  async getVersion() {
    try {
      const result = await this.query('SELECT version()');
      return result.rows[0].version;
    } catch (error) {
      return 'Unknown';
    }
  }

  // Get database statistics
  async getStats() {
    try {
      const stats = await this.query(`
        SELECT 
          pg_size_pretty(pg_database_size($1)) as database_size,
          (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public') as table_count,
          (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public') as column_count
      `, [process.env.DB_NAME || 'brewmaster_db']);
      
      return stats.rows[0];
    } catch (error) {
      console.error('Error getting database stats:', error.message);
      return null;
    }
  }

  // Graceful shutdown
  async shutdown() {
    try {
      if (this.pool) {
        console.log('🔄 Closing database connection pool...');
        await this.pool.end();
        console.log('✅ Database connection pool closed');
      }
    } catch (error) {
      console.error('❌ Error closing database connection:', error.message);
    }
  }
}

// Create singleton instance
const databaseConnection = new DatabaseConnection();

module.exports = databaseConnection;