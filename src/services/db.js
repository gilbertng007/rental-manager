import initSqlJs from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

let SQL = null;
let sqlDb = null;
let dbWrapper = null;
let saveTimer = null;

const DB_NAME = 'rental.db';

async function loadFromStorage() {
  try {
    if (window.Capacitor?.Filesystem) {
      const { Filesystem } = window.Capacitor;
      try {
        const result = await Filesystem.readFile({
          path: DB_NAME,
          directory: 'DOCUMENTS',
        });
        return new Uint8Array(result.data);
      } catch {
        return null;
      }
    }
  } catch {}

  try {
    const stored = localStorage.getItem('rental_db');
    if (stored) {
      const chars = atob(stored);
      const bytes = new Uint8Array(chars.length);
      for (let i = 0; i < chars.length; i++) {
        bytes[i] = chars.charCodeAt(i);
      }
      return bytes;
    }
  } catch {}

  return null;
}

async function saveToStorage(data) {
  try {
    if (window.Capacitor?.Filesystem) {
      const { Filesystem } = window.Capacitor;
      await Filesystem.writeFile({
        path: DB_NAME,
        data: Array.from(data),
        directory: 'DOCUMENTS',
        recursive: true,
      });
      return;
    }
  } catch {}

  try {
    let binary = '';
    for (let i = 0; i < data.length; i++) {
      binary += String.fromCharCode(data[i]);
    }
    localStorage.setItem('rental_db', btoa(binary));
  } catch {}
}

function debouncedSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (sqlDb) {
      saveToStorage(sqlDb.export());
    }
  }, 300);
}

class Statement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
  }

  all(...params) {
    const stmt = this.db.prepare(this.sql);
    if (params.length > 0) stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  get(...params) {
    const stmt = this.db.prepare(this.sql);
    if (params.length > 0) stmt.bind(params);
    let row = null;
    if (stmt.step()) {
      row = stmt.getAsObject();
    }
    stmt.free();
    return row;
  }

  run(...params) {
    const stmt = this.db.prepare(this.sql);
    if (params.length > 0) stmt.bind(params);
    stmt.step();
    stmt.free();
    const result = this.db.exec('SELECT last_insert_rowid() as id');
    const lastInsertRowid = result[0]?.values[0]?.[0] || 0;
    const changes = this.db.getRowsModified();
    debouncedSave();
    return { lastInsertRowid, changes };
  }
}

class DBWrapper {
  constructor(db) {
    this._db = db;
  }

  prepare(sql) {
    return new Statement(this._db, sql);
  }

  exec(sql) {
    this._db.run(sql);
    debouncedSave();
  }

  transaction(fn) {
    return (...args) => {
      this._db.run('BEGIN');
      try {
        const result = fn(...args);
        this._db.run('COMMIT');
        debouncedSave();
        return result;
      } catch (e) {
        this._db.run('ROLLBACK');
        throw e;
      }
    };
  }
}

export async function initDatabase() {
  if (dbWrapper) return dbWrapper;

  SQL = await initSqlJs({
    locateFile: () => sqlWasmUrl,
  });

  const buffer = await loadFromStorage();
  sqlDb = new SQL.Database(buffer);

  dbWrapper = new DBWrapper(sqlDb);

  dbWrapper.exec('PRAGMA journal_mode=MEMORY');
  dbWrapper.exec('PRAGMA foreign_keys=ON');

  dbWrapper.exec(`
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
      room_id INTEGER NOT NULL,
      tenant_id INTEGER NOT NULL,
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
      lease_id INTEGER NOT NULL,
      room_id INTEGER NOT NULL,
      tenant_id INTEGER NOT NULL,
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
      lease_id INTEGER NOT NULL,
      room_id INTEGER NOT NULL,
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
      room_id INTEGER NOT NULL,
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

  return dbWrapper;
}

export function getDb() {
  return dbWrapper;
}

export function forceSave() {
  if (sqlDb) {
    saveToStorage(sqlDb.export());
  }
}
