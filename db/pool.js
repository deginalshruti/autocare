const mysql = require("mysql2/promise");

let pool;

function getDatabaseConfig() {
    if (process.env.NODE_ENV === "production") {
        const required = ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"];
        const missing = required.filter(key => !process.env[key]?.trim());
        if (missing.length) {
            throw new Error(`Production requires database environment variables: ${missing.join(", ")}.`);
        }
    }

    return {
        host: process.env.DB_HOST || "localhost",
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
        database: process.env.DB_NAME || "autocare_db"
    };
}

function getPool() {
    if (!pool) {
        pool = mysql.createPool({
            ...getDatabaseConfig(),
            waitForConnections: true,
            connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
            queueLimit: 0,
            timezone: "Z",
            charset: "utf8mb4",
            multipleStatements: true
        });
    }
    return pool;
}

async function testConnection() {
    const [rows] = await getPool().query("SELECT 1 AS ok");
    return rows[0] && rows[0].ok === 1;
}

async function closePool() {
    if (pool) {
        await pool.end();
        pool = undefined;
    }
}

module.exports = { getDatabaseConfig, getPool, testConnection, closePool };
