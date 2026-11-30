const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

/**
 * Initializes the linkup database and all required tables from schema.sql
 * without dropping existing tables or records.
 */
async function initDatabase() {
  const dbName = process.env.DB_NAME || 'linkup';
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    const schemaPath = path.join(__dirname, 'schema.sql');
    let schemaSql = fs.readFileSync(schemaPath, 'utf8');

    // Allow custom DB_NAME from environment if overridden
    if (dbName !== 'linkup') {
      schemaSql = schemaSql
        .replace(/CREATE DATABASE IF NOT EXISTS linkup/g, `CREATE DATABASE IF NOT EXISTS \`${dbName}\``)
        .replace(/USE linkup;/g, `USE \`${dbName}\`;`);
    }

    await connection.query(schemaSql);
    console.log(`Database '${dbName}' and tables initialized successfully.`);
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  initDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Database initialization failed:', err.message);
      process.exit(1);
    });
}

module.exports = { initDatabase };
