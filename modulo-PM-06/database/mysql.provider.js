"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.crearPool = crearPool;
const promise_1 = require("mysql2/promise");
function crearPool(cfg) {
    return (0, promise_1.createPool)({
        host: cfg.get('DB_HOST', 'localhost'),
        port: Number(cfg.get('DB_PORT', 3306)),
        user: cfg.get('DB_USER', 'root'),
        password: cfg.get('DB_PASSWORD', ''),
        database: cfg.get('DB_NAME', 'cocina_economica'),
        ssl: cfg.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : undefined,
        waitForConnections: true,
        connectionLimit: 10,
        dateStrings: true,
        decimalNumbers: true,
    });
}
//# sourceMappingURL=mysql.provider.js.map