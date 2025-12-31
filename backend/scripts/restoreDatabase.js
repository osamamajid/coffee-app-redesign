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

async function restoreDatabase(backupFilePath) {
  try {
    if (!fs.existsSync(backupFilePath)) {
      throw new Error(`Backup file not found: ${backupFilePath}`);
    }

    console.log(`🔄 Starting database restore from: ${backupFilePath}`);

    const backupContent = fs.readFileSync(backupFilePath, 'utf8');
    
    // Split backup content into individual statements
    const statements = backupContent
      .split(';\n')
      .filter(stmt => stmt.trim().length > 0 && !stmt.trim().startsWith('--'))
      .map(stmt => stmt.trim() + ';');

    console.log(`📋 Found ${statements.length} SQL statements to execute`);

    // Start transaction
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      
      // Disable foreign key checks temporarily
      await client.query('SET session_replication_role = replica;');
      
      let executedStatements = 0;
      
      for (const statement of statements) {
        if (statement.trim().length === 0) continue;
        
        try {
          await client.query(statement);
          executedStatements++;
          
          if (executedStatements % 10 === 0) {
            console.log(`⚡ Executed ${executedStatements}/${statements.length} statements...`);
          }
        } catch (stmtError) {
          console.warn(`⚠️  Warning: Failed to execute statement: ${stmtError.message}`);
          console.warn(`Statement: ${statement.substring(0, 100)}...`);
          // Continue with next statement rather than failing completely
        }
      }
      
      // Re-enable foreign key checks
      await client.query('SET session_replication_role = DEFAULT;');
      
      // Commit transaction
      await client.query('COMMIT');
      
      console.log(`✅ Database restore completed successfully!`);
      console.log(`📊 Executed ${executedStatements} statements`);
      
    } catch (error) {
      // Rollback transaction on error
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('❌ Database restore failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

async function listAvailableBackups() {
  const backupDir = path.join(__dirname, '..', 'backups');
  
  if (!fs.existsSync(backupDir)) {
    console.log('📁 No backups directory found');
    return [];
  }
  
  const files = fs.readdirSync(backupDir)
    .filter(file => file.startsWith('coffee_shop_backup_') && file.endsWith('.sql'))
    .map(file => {
      const filePath = path.join(backupDir, file);
      const stats = fs.statSync(filePath);
      return {
        name: file,
        path: filePath,
        size: stats.size,
        sizeMB: (stats.size / (1024 * 1024)).toFixed(2),
        created: stats.birthtime,
        modified: stats.mtime
      };
    })
    .sort((a, b) => b.modified - a.modified);
  
  return files;
}

function formatDate(date) {
  return new Date(date).toLocaleString();
}

// Main execution
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    // List available backups
    console.log('📋 Available Backups:\n');
    const backups = await listAvailableBackups();
    
    if (backups.length === 0) {
      console.log('No backup files found.');
      return;
    }
    
    backups.forEach((backup, index) => {
      console.log(`${index + 1}. ${backup.name}`);
      console.log(`   📅 Created: ${formatDate(backup.created)}`);
      console.log(`   📊 Size: ${backup.sizeMB} MB`);
      console.log(`   📂 Path: ${backup.path}\n`);
    });
    
    console.log('💡 To restore a backup, run:');
    console.log('   node restoreDatabase.js <backup_file_path>');
    console.log('   or');
    console.log('   node restoreDatabase.js <backup_number>');
    
  } else {
    const arg = args[0];
    let backupFilePath = arg;
    
    // If argument is a number, use that backup
    const backupNumber = parseInt(arg);
    if (!isNaN(backupNumber) && backupNumber > 0) {
      const backups = await listAvailableBackups();
      if (backupNumber <= backups.length) {
        backupFilePath = backups[backupNumber - 1].path;
      } else {
        throw new Error(`Invalid backup number: ${backupNumber}. Only ${backups.length} backups available.`);
      }
    }
    
    // Confirm before restoring
    console.log(`⚠️  WARNING: This will overwrite the current database!`);
    console.log(`📁 Backup file: ${backupFilePath}`);
    
    const readline = require('readline').createInterface({
      input: process.stdin,
      output: process.stdout
    });
    
    const answer = await new Promise((resolve) => {
      readline.question('Are you sure you want to continue? (yes/no): ', resolve);
    });
    
    readline.close();
    
    if (answer.toLowerCase() !== 'yes' && answer.toLowerCase() !== 'y') {
      console.log('❌ Restore cancelled by user');
      process.exit(0);
    }
    
    await restoreDatabase(backupFilePath);
  }
}

// Run main function
if (require.main === module) {
  main().then(() => {
    console.log('✨ Database restore process completed');
    process.exit(0);
  }).catch((error) => {
    console.error('💥 Database restore process failed:', error);
    process.exit(1);
  });
}

module.exports = { restoreDatabase, listAvailableBackups };