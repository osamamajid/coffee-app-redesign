const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Database configuration
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'coffee_shop_db',
  user: process.env.DB_USER || 'coffee_user',
  password: process.env.DB_PASSWORD || 'coffee_password',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

async function createBackup() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(__dirname, '..', 'backups');
  const backupFile = path.join(backupDir, `coffee_shop_backup_${timestamp}.sql`);

  try {
    // Ensure backup directory exists
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    console.log('🔄 Starting database backup...');

    // Get all tables in the database
    const tablesQuery = `
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `;

    const tablesResult = await pool.query(tablesQuery);
    const tables = tablesResult.rows.map(row => row.table_name);

    console.log(`📋 Found ${tables.length} tables to backup`);

    let backupContent = `-- Coffee Shop Database Backup
-- Created: ${new Date().toISOString()}
-- Database: ${pool.options.database}

`;

    // Add table creation and data for each table
    for (const table of tables) {
      console.log(`📄 Backing up table: ${table}`);
      
      // Get table structure
      const structureQuery = `
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_name = $1
        ORDER BY ordinal_position;
      `;

      const structureResult = await pool.query(structureQuery, [table]);
      const columns = structureResult.rows;

      // Create table statement
      backupContent += `\n-- Table structure for ${table}\n`;
      backupContent += `DROP TABLE IF EXISTS ${table} CASCADE;\n`;
      
      let createTableSQL = `CREATE TABLE ${table} (\n`;
      const columnDefs = [];
      
      for (const column of columns) {
        let columnDef = `  ${column.column_name} ${column.data_type}`;
        
        if (column.data_type === 'character varying') {
          columnDef += '(255)';
        }
        
        if (column.is_nullable === 'NO') {
          columnDef += ' NOT NULL';
        }
        
        if (column.column_default) {
          columnDef += ` DEFAULT ${column.column_default}`;
        }
        
        columnDefs.push(columnDef);
      }
      
      createTableSQL += columnDefs.join(',\n');
      createTableSQL += '\n);\n\n';
      backupContent += createTableSQL;

      // Get table data
      const dataQuery = `SELECT * FROM ${table}`;
      const dataResult = await pool.query(dataQuery);
      
      if (dataResult.rows.length > 0) {
        backupContent += `-- Data for ${table}\n`;
        
        for (const row of dataResult.rows) {
          const values = [];
          const columns = Object.keys(row);
          
          for (const column of columns) {
            let value = row[column];
            
            if (value === null) {
              values.push('NULL');
            } else if (typeof value === 'string') {
              // Escape single quotes
              value = value.replace(/'/g, "''");
              values.push(`'${value}'`);
            } else if (value instanceof Date) {
              values.push(`'${value.toISOString()}'`);
            } else {
              values.push(value);
            }
          }
          
          backupContent += `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${values.join(', ')});\n`;
        }
        backupContent += '\n';
      }
    }

    // Write backup file
    fs.writeFileSync(backupFile, backupContent);
    
    // Get file size
    const stats = fs.statSync(backupFile);
    const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
    
    console.log(`✅ Backup completed successfully!`);
    console.log(`📁 Backup file: ${backupFile}`);
    console.log(`📊 File size: ${fileSizeMB} MB`);
    
    // Clean up old backups (keep only last 10)
    await cleanupOldBackups();
    
  } catch (error) {
    console.error('❌ Backup failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

async function cleanupOldBackups() {
  try {
    const backupDir = path.join(__dirname, '..', 'backups');
    
    if (!fs.existsSync(backupDir)) return;
    
    const files = fs.readdirSync(backupDir)
      .filter(file => file.startsWith('coffee_shop_backup_') && file.endsWith('.sql'))
      .map(file => ({
        name: file,
        path: path.join(backupDir, file),
        time: fs.statSync(path.join(backupDir, file)).mtime
      }))
      .sort((a, b) => b.time - a.time);
    
    // Keep only the 10 most recent backups
    if (files.length > 10) {
      const toDelete = files.slice(10);
      
      for (const file of toDelete) {
        fs.unlinkSync(file.path);
        console.log(`🗑️  Deleted old backup: ${file.name}`);
      }
    }
    
  } catch (error) {
    console.warn('⚠️  Failed to cleanup old backups:', error.message);
  }
}

// Main execution
if (require.main === module) {
  createBackup().then(() => {
    console.log('✨ Database backup process completed');
    process.exit(0);
  }).catch((error) => {
    console.error('💥 Database backup process failed:', error);
    process.exit(1);
  });
}

module.exports = { createBackup };