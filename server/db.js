import initSqlJs from 'sql.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let dataDir;
if (process.env.USER_DATA_PATH) {
  dataDir = process.env.USER_DATA_PATH;
} else {
  dataDir = path.join(__dirname, '..', 'data');
}
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, 'rental.db');

let db = null;
let sqlDb = null;
let SQL = null;

function saveToDisk() {
  if (sqlDb) {
    fs.writeFileSync(dbPath, Buffer.from(sqlDb.export()));
  }
}

class Statement {
  constructor(database, sql) {
    this.database = database;
    this.sql = sql;
  }

  all(...params) {
    const stmt = this.database.prepare(this.sql);
    if (params.length > 0) stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  get(...params) {
    const stmt = this.database.prepare(this.sql);
    if (params.length > 0) stmt.bind(params);
    let row = null;
    if (stmt.step()) {
      row = stmt.getAsObject();
    }
    stmt.free();
    return row;
  }

  run(...params) {
    const stmt = this.database.prepare(this.sql);
    if (params.length > 0) stmt.bind(params);
    stmt.step();
    stmt.free();
    const lastInsertRowid = this.database.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
    const changes = this.database.getRowsModified();
    saveToDisk();
    return { lastInsertRowid, changes };
  }
}

class DBWrapper {
  constructor(sqlDb) {
    this._db = sqlDb;
  }

  prepare(sql) {
    return new Statement(this._db, sql);
  }

  exec(sql) {
    this._db.run(sql);
    saveToDisk();
  }

  transaction(fn) {
    return (...args) => {
      this._db.run('BEGIN');
      try {
        const result = fn(...args);
        this._db.run('COMMIT');
        saveToDisk();
        return result;
      } catch (e) {
        this._db.run('ROLLBACK');
        throw e;
      }
    };
  }
}

async function initDb() {
  SQL = await initSqlJs();

  let buffer;
  if (fs.existsSync(dbPath)) {
    buffer = fs.readFileSync(dbPath);
  }

  sqlDb = new SQL.Database(buffer);
  db = new DBWrapper(sqlDb);

  db.exec('PRAGMA journal_mode=WAL');
  db.exec('PRAGMA foreign_keys=ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name VARCHAR(50) NOT NULL,
      floor VARCHAR(20) DEFAULT '',
      area DECIMAL(10,2) DEFAULT 0,
      status VARCHAR(20) DEFAULT 'vacant',
      description TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tenants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name VARCHAR(50) NOT NULL,
      phone VARCHAR(20) DEFAULT '',
      id_card VARCHAR(30) DEFAULT '',
      emergency_contact VARCHAR(50) DEFAULT '',
      emergency_phone VARCHAR(20) DEFAULT '',
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS leases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id),
      tenant_id INTEGER NOT NULL REFERENCES tenants(id),
      start_date DATE NOT NULL,
      end_date DATE,
      monthly_rent DECIMAL(10,2) NOT NULL,
      deposit DECIMAL(10,2) DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS rent_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lease_id INTEGER NOT NULL REFERENCES leases(id),
      room_id INTEGER NOT NULL REFERENCES rooms(id),
      tenant_id INTEGER NOT NULL REFERENCES tenants(id),
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      rent_amount DECIMAL(10,2) NOT NULL,
      rent_paid DECIMAL(10,2) DEFAULT 0,
      paid_date DATE,
      status VARCHAR(20) DEFAULT 'unpaid',
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(lease_id, year, month)
    );

    CREATE TABLE IF NOT EXISTS utility_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lease_id INTEGER NOT NULL REFERENCES leases(id),
      room_id INTEGER NOT NULL REFERENCES rooms(id),
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      water_reading_prev DECIMAL(10,2) DEFAULT 0,
      water_reading_curr DECIMAL(10,2) DEFAULT 0,
      water_usage DECIMAL(10,2) DEFAULT 0,
      water_rate DECIMAL(10,4) DEFAULT 0,
      water_amount DECIMAL(10,2) DEFAULT 0,
      electricity_reading_prev DECIMAL(10,2) DEFAULT 0,
      electricity_reading_curr DECIMAL(10,2) DEFAULT 0,
      electricity_usage DECIMAL(10,2) DEFAULT 0,
      electricity_rate DECIMAL(10,4) DEFAULT 0,
      electricity_amount DECIMAL(10,2) DEFAULT 0,
      total_amount DECIMAL(10,2) DEFAULT 0,
      is_paid INTEGER DEFAULT 0,
      paid_date DATE,
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(lease_id, year, month)
    );

    CREATE TABLE IF NOT EXISTS furniture_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id),
      name VARCHAR(100) NOT NULL,
      category VARCHAR(50) DEFAULT '其他',
      quantity INTEGER DEFAULT 1,
      purchase_date DATE,
      purchase_price DECIMAL(10,2) DEFAULT 0,
      condition VARCHAR(50) DEFAULT 'good',
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

const ready = initDb();

export { ready };
export default {
  prepare: (sql) => db.prepare(sql),
  exec: (sql) => db.exec(sql),
  transaction: (fn) => db.transaction(fn),
};
