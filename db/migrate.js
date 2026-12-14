require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

async function initDatabase() {
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST || "localhost",
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
        allowPublicKeyRetrieval: true,
        multipleStatements: true
    });

    try {
        const dbName = process.env.DB_NAME || "autocare_db";
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
        await connection.query(`USE \`${dbName}\``);

        const schemaFiles = [
            "schema.sql",
            "migrations_notifications.sql",
            "migrations_ecommerce.sql",
            "migrations_auth_security.sql",
            "migrations_tracking.sql",
            "migrations_service_tracking.sql"
        ];

        for (const file of schemaFiles) {
            const sqlPath = path.join(__dirname, file);
            if (fs.existsSync(sqlPath)) {
                const sql = fs.readFileSync(sqlPath, "utf8")
                    .replace(/CREATE\s+DATABASE\s+IF\s+NOT\s+EXISTS[^;]+;/gi, "")
                    .replace(/USE\s+[^;]+;/gi, "");
                await connection.query(sql);
            }
        }
    } finally {
        await connection.end();
    }
}

if (require.main === module) {
    initDatabase()
        .then(() => {
            console.log("Database migrations completed successfully.");
            process.exit(0);
        })
        .catch((err) => {
            console.error("Database migration failed:", err.code || err.message || err);
            process.exit(1);
        });
}

module.exports = { initDatabase };
