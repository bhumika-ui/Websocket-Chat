const mysql = require('mysql2/promise');

let pool;

async function connectDB() {
  try{
    pool = mysql.createPool({
      host: process.env.MYSQL_HOST || 'localhost',
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD || '',
      database: process.env.MYSQL_DATABASE || 'ws_chat',
      waitForConnections: true,
      connectionLimit: 10
    });

    const connection = await pool.getConnection();
    console.log('MySQL connected');
    connection.release();
  } catch(err){
    console.error('MySQL connection error:', err);
    process.exit(1);
  }
}

function getPool(){
  return pool;
}

module.exports = { connectDB, getPool };