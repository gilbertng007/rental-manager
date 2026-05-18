import { getDb, initDatabase } from './db.js';

let ready = null;

function db() {
  return getDb();
}

function ensureReady() {
  if (!ready) {
    ready = initDatabase();
  }
  return ready;
}

// === Dashboard ===
async function getStats() {
  await ensureReady();
  const d = db();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const roomStats = d.prepare(`
    SELECT
      COUNT(*) as total,
      COALESCE(SUM(CASE WHEN status = 'occupied' THEN 1 ELSE 0 END), 0) as occupied,
      COALESCE(SUM(CASE WHEN status = 'vacant' THEN 1 ELSE 0 END), 0) as vacant
    FROM rooms
  `).get();

  const rentStats = d.prepare(`
    SELECT
      COALESCE(SUM(rent_amount), 0) as total_due,
      COALESCE(SUM(rent_paid), 0) as total_paid,
      COUNT(*) as total_count,
      COALESCE(SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END), 0) as paid_count,
      COALESCE(SUM(CASE WHEN status = 'unpaid' THEN 1 ELSE 0 END), 0) as unpaid_count
    FROM rent_records
    WHERE year = ? AND month = ?
  `).get(year, month);

  const utilityStats = d.prepare(`
    SELECT
      COUNT(*) as total_count,
      COALESCE(SUM(CASE WHEN is_paid = 1 THEN 1 ELSE 0 END), 0) as paid_count,
      COALESCE(SUM(CASE WHEN is_paid = 0 THEN 1 ELSE 0 END), 0) as unpaid_count,
      COALESCE(SUM(total_amount), 0) as total_amount
    FROM utility_records
    WHERE year = ? AND month = ?
  `).get(year, month);

  const pendingRent = d.prepare(`
    SELECT rr.*, r.name as room_name, t.name as tenant_name
    FROM rent_records rr
    JOIN rooms r ON rr.room_id = r.id
    JOIN tenants t ON rr.tenant_id = t.id
    WHERE rr.year = ? AND rr.month = ? AND rr.status != 'paid'
    ORDER BY r.name
  `).all(year, month);

  const monthlyIncome = [];
  for (let i = 5; i >= 0; i--) {
    let m = month - i;
    let y = year;
    if (m <= 0) { m += 12; y -= 1; }
    const found = d.prepare(`
      SELECT COALESCE(SUM(rent_paid), 0) as total_income
      FROM rent_records
      WHERE year = ? AND month = ?
    `).get(y, m);
    monthlyIncome.push({
      year: y, month: m,
      total_income: found ? found.total_income : 0,
      label: `${y}-${String(m).padStart(2, '0')}`
    });
  }

  return {
    room: roomStats,
    rent: { ...rentStats, pending: pendingRent },
    utility: utilityStats,
    incomeTrend: monthlyIncome
  };
}

// === Rooms ===
async function getRooms() {
  await ensureReady();
  return db().prepare(`
    SELECT r.*, t.name as tenant_name
    FROM rooms r
    LEFT JOIN leases l ON r.id = l.room_id AND l.end_date IS NULL
    LEFT JOIN tenants t ON l.tenant_id = t.id
    ORDER BY r.name
  `).all();
}

async function createRoom(data) {
  await ensureReady();
  const { name, floor, area, status, description } = data;
  if (!name) throw new Error('房间名称不能为空');
  const result = db().prepare(
    'INSERT INTO rooms (name, floor, area, status, description) VALUES (?, ?, ?, ?, ?)'
  ).run(name, floor || '', area || 0, status || 'vacant', description || '');
  return db().prepare('SELECT * FROM rooms WHERE id = ?').get(result.lastInsertRowid);
}

async function updateRoom(id, data) {
  await ensureReady();
  const existing = db().prepare('SELECT * FROM rooms WHERE id = ?').get(id);
  if (!existing) throw new Error('房间不存在');
  db().prepare(`
    UPDATE rooms SET name=?, floor=?, area=?, status=?, description=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(
    data.name ?? existing.name, data.floor ?? existing.floor, data.area ?? existing.area,
    data.status ?? existing.status, data.description ?? existing.description, id
  );
  return db().prepare('SELECT * FROM rooms WHERE id = ?').get(id);
}

async function deleteRoom(id) {
  await ensureReady();
  const existing = db().prepare('SELECT * FROM rooms WHERE id = ?').get(id);
  if (!existing) throw new Error('房间不存在');
  const activeLease = db().prepare('SELECT id FROM leases WHERE room_id = ? AND end_date IS NULL').get(id);
  if (activeLease) throw new Error('该房间有活跃租约，无法删除');
  db().prepare('DELETE FROM rooms WHERE id = ?').run(id);
  return { success: true };
}

// === Tenants ===
async function getTenants() {
  await ensureReady();
  return db().prepare(`
    SELECT t.*, r.name as room_name, l.id as lease_id
    FROM tenants t
    LEFT JOIN leases l ON t.id = l.tenant_id AND l.end_date IS NULL
    LEFT JOIN rooms r ON l.room_id = r.id
    ORDER BY t.name
  `).all();
}

async function createTenant(data) {
  await ensureReady();
  const { name, phone, id_card, emergency_contact, emergency_phone, notes } = data;
  if (!name) throw new Error('租客姓名不能为空');
  const result = db().prepare(
    'INSERT INTO tenants (name, phone, id_card, emergency_contact, emergency_phone, notes) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(name, phone || '', id_card || '', emergency_contact || '', emergency_phone || '', notes || '');
  return db().prepare('SELECT * FROM tenants WHERE id = ?').get(result.lastInsertRowid);
}

async function updateTenant(id, data) {
  await ensureReady();
  const existing = db().prepare('SELECT * FROM tenants WHERE id = ?').get(id);
  if (!existing) throw new Error('租客不存在');
  db().prepare(`
    UPDATE tenants SET name=?, phone=?, id_card=?, emergency_contact=?, emergency_phone=?, notes=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(
    data.name ?? existing.name, data.phone ?? existing.phone, data.id_card ?? existing.id_card,
    data.emergency_contact ?? existing.emergency_contact, data.emergency_phone ?? existing.emergency_phone,
    data.notes ?? existing.notes, id
  );
  return db().prepare('SELECT * FROM tenants WHERE id = ?').get(id);
}

async function deleteTenant(id) {
  await ensureReady();
  const existing = db().prepare('SELECT * FROM tenants WHERE id = ?').get(id);
  if (!existing) throw new Error('租客不存在');
  const activeLease = db().prepare('SELECT id FROM leases WHERE tenant_id = ? AND end_date IS NULL').get(id);
  if (activeLease) throw new Error('该租客有活跃租约，无法删除');
  db().prepare('DELETE FROM tenants WHERE id = ?').run(id);
  return { success: true };
}

// === Leases ===
async function getLeases() {
  await ensureReady();
  return db().prepare(`
    SELECT l.*, r.name as room_name, t.name as tenant_name, t.phone as tenant_phone
    FROM leases l JOIN rooms r ON l.room_id = r.id JOIN tenants t ON l.tenant_id = t.id
    ORDER BY l.start_date DESC
  `).all();
}

async function getActiveLeases() {
  await ensureReady();
  return db().prepare(`
    SELECT l.*, r.name as room_name, t.name as tenant_name, t.phone as tenant_phone
    FROM leases l JOIN rooms r ON l.room_id = r.id JOIN tenants t ON l.tenant_id = t.id
    WHERE l.end_date IS NULL ORDER BY r.name
  `).all();
}

async function createLease(data) {
  await ensureReady();
  const { room_id, tenant_id, start_date, monthly_rent, deposit, notes } = data;
  if (!room_id || !tenant_id || !start_date || !monthly_rent) {
    throw new Error('房间、租客、入住日期和月租金为必填项');
  }
  const room = db().prepare('SELECT * FROM rooms WHERE id = ?').get(room_id);
  if (!room) throw new Error('房间不存在');
  if (room.status === 'occupied') throw new Error('该房间已有租客');

  const activeLease = db().prepare('SELECT id FROM leases WHERE tenant_id = ? AND end_date IS NULL').get(tenant_id);
  if (activeLease) throw new Error('该租客已有活跃租约');

  const result = db().prepare(`
    INSERT INTO leases (room_id, tenant_id, start_date, monthly_rent, deposit, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(room_id, tenant_id, start_date, monthly_rent, deposit || 0, notes || '');

  db().prepare('UPDATE rooms SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run('occupied', room_id);

  const startDate = new Date(start_date);
  const year = startDate.getFullYear();
  const month = startDate.getMonth() + 1;
  db().prepare(`
    INSERT OR IGNORE INTO rent_records (lease_id, room_id, tenant_id, year, month, rent_amount, status)
    VALUES (?, ?, ?, ?, ?, ?, 'unpaid')
  `).run(result.lastInsertRowid, room_id, tenant_id, year, month, monthly_rent);

  return db().prepare(`
    SELECT l.*, r.name as room_name, t.name as tenant_name
    FROM leases l JOIN rooms r ON l.room_id = r.id JOIN tenants t ON l.tenant_id = t.id WHERE l.id = ?
  `).get(result.lastInsertRowid);
}

async function checkoutLease(id, data) {
  await ensureReady();
  if (!data.end_date) throw new Error('退租日期不能为空');
  const lease = db().prepare('SELECT * FROM leases WHERE id = ?').get(id);
  if (!lease) throw new Error('租约不存在');
  if (lease.end_date) throw new Error('该租约已退租');
  db().prepare('UPDATE leases SET end_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(data.end_date, id);
  db().prepare('UPDATE rooms SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run('vacant', lease.room_id);
  return { success: true };
}

// === Rent Records ===
async function getRentRecords(params = {}) {
  await ensureReady();
  let sql = `
    SELECT rr.*, r.name as room_name, t.name as tenant_name
    FROM rent_records rr JOIN rooms r ON rr.room_id = r.id JOIN tenants t ON rr.tenant_id = t.id WHERE 1=1
  `;
  const vals = [];
  if (params.year) { sql += ' AND rr.year = ?'; vals.push(Number(params.year)); }
  if (params.month) { sql += ' AND rr.month = ?'; vals.push(Number(params.month)); }
  if (params.room_id) { sql += ' AND rr.room_id = ?'; vals.push(Number(params.room_id)); }
  if (params.status) { sql += ' AND rr.status = ?'; vals.push(params.status); }
  sql += ' ORDER BY rr.year DESC, rr.month DESC, r.name';
  return db().prepare(sql).all(...vals);
}

async function createRentRecord(data) {
  await ensureReady();
  const { lease_id, room_id, tenant_id, year, month, rent_amount, notes } = data;
  if (!lease_id || !room_id || !tenant_id || !year || !month || !rent_amount) {
    throw new Error('必填项不完整');
  }
  try {
    const result = db().prepare(`
      INSERT INTO rent_records (lease_id, room_id, tenant_id, year, month, rent_amount, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, 'unpaid', ?)
    `).run(lease_id, room_id, tenant_id, year, month, rent_amount, notes || '');
    return db().prepare(`
      SELECT rr.*, r.name as room_name, t.name as tenant_name
      FROM rent_records rr JOIN rooms r ON rr.room_id = r.id JOIN tenants t ON rr.tenant_id = t.id WHERE rr.id = ?
    `).get(result.lastInsertRowid);
  } catch (e) {
    if (e.message && e.message.includes('UNIQUE')) {
      throw new Error('该租约该月份已有租金记录');
    }
    throw e;
  }
}

async function batchCreateRent(data) {
  await ensureReady();
  const { year, month } = data;
  if (!year || !month) throw new Error('年份和月份为必填项');

  const activeLeases = db().prepare('SELECT * FROM leases WHERE end_date IS NULL').all();
  let created = 0;

  const tx = db().transaction(() => {
    for (const lease of activeLeases) {
      const result = db().prepare(`
        INSERT OR IGNORE INTO rent_records (lease_id, room_id, tenant_id, year, month, rent_amount, status)
        VALUES (?, ?, ?, ?, ?, ?, 'unpaid')
      `).run(lease.id, lease.room_id, lease.tenant_id, year, month, lease.monthly_rent);
      if (result.changes > 0) created++;
    }
  });
  tx();

  return { created, message: `成功生成了 ${created} 条租金记录` };
}

async function payRent(id, data) {
  await ensureReady();
  const record = db().prepare('SELECT * FROM rent_records WHERE id = ?').get(id);
  if (!record) throw new Error('租金记录不存在');

  const paid = Number(data.rent_paid) || 0;
  let status = 'unpaid';
  if (paid >= record.rent_amount) status = 'paid';
  else if (paid > 0) status = 'partial';

  db().prepare(`
    UPDATE rent_records SET rent_paid=?, paid_date=?, status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(paid, data.paid_date || null, status, id);

  return db().prepare(`
    SELECT rr.*, r.name as room_name, t.name as tenant_name
    FROM rent_records rr JOIN rooms r ON rr.room_id = r.id JOIN tenants t ON rr.tenant_id = t.id WHERE rr.id = ?
  `).get(id);
}

// === Utility Records ===
async function getUtilityRecords(params = {}) {
  await ensureReady();
  let sql = `
    SELECT ur.*, r.name as room_name, t.name as tenant_name
    FROM utility_records ur JOIN rooms r ON ur.room_id = r.id
    JOIN leases l ON ur.lease_id = l.id JOIN tenants t ON l.tenant_id = t.id WHERE 1=1
  `;
  const vals = [];
  if (params.year) { sql += ' AND ur.year = ?'; vals.push(Number(params.year)); }
  if (params.month) { sql += ' AND ur.month = ?'; vals.push(Number(params.month)); }
  if (params.room_id) { sql += ' AND ur.room_id = ?'; vals.push(Number(params.room_id)); }
  sql += ' ORDER BY ur.year DESC, ur.month DESC, r.name';
  return db().prepare(sql).all(...vals);
}

async function getPrevReading(params) {
  await ensureReady();
  const { lease_id, year, month } = params;
  if (!lease_id || !year || !month) return {};
  const prevYear = Number(month) === 1 ? Number(year) - 1 : Number(year);
  const prevMonth = Number(month) === 1 ? 12 : Number(month) - 1;
  const prev = db().prepare(`
    SELECT water_reading_curr, electricity_reading_curr
    FROM utility_records WHERE lease_id = ? AND year = ? AND month = ?
  `).get(lease_id, prevYear, prevMonth);
  return prev || { water_reading_curr: 0, electricity_reading_curr: 0 };
}

async function createUtilityRecord(data) {
  await ensureReady();
  const { lease_id, room_id, year, month, water_reading_prev, water_reading_curr, water_rate,
    electricity_reading_prev, electricity_reading_curr, electricity_rate, notes } = data;
  if (!lease_id || !room_id || !year || !month) throw new Error('租约、房间、年份和月份为必填项');

  const wPrev = Number(water_reading_prev) || 0;
  const wCurr = Number(water_reading_curr) || 0;
  const wRate = Number(water_rate) || 0;
  const wUsage = Math.max(0, wCurr - wPrev);
  const wAmount = wUsage * wRate;

  const ePrev = Number(electricity_reading_prev) || 0;
  const eCurr = Number(electricity_reading_curr) || 0;
  const eRate = Number(electricity_rate) || 0;
  const eUsage = Math.max(0, eCurr - ePrev);
  const eAmount = eUsage * eRate;

  const totalAmount = wAmount + eAmount;

  try {
    const result = db().prepare(`
      INSERT INTO utility_records (
        lease_id, room_id, year, month,
        water_reading_prev, water_reading_curr, water_usage, water_rate, water_amount,
        electricity_reading_prev, electricity_reading_curr, electricity_usage, electricity_rate, electricity_amount,
        total_amount, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(lease_id, room_id, year, month, wPrev, wCurr, wUsage, wRate, wAmount,
      ePrev, eCurr, eUsage, eRate, eAmount, totalAmount, notes || '');
    return db().prepare(`
      SELECT ur.*, r.name as room_name, t.name as tenant_name
      FROM utility_records ur JOIN rooms r ON ur.room_id = r.id
      JOIN leases l ON ur.lease_id = l.id JOIN tenants t ON l.tenant_id = t.id WHERE ur.id = ?
    `).get(result.lastInsertRowid);
  } catch (e) {
    if (e.message && e.message.includes('UNIQUE')) throw new Error('该租约该月份已有水电费记录');
    throw e;
  }
}

async function updateUtilityRecord(id, data) {
  await ensureReady();
  const existing = db().prepare('SELECT * FROM utility_records WHERE id = ?').get(id);
  if (!existing) throw new Error('水电费记录不存在');

  const wPrev = Number(data.water_reading_prev ?? existing.water_reading_prev);
  const wCurr = Number(data.water_reading_curr ?? existing.water_reading_curr);
  const wRate = Number(data.water_rate ?? existing.water_rate);
  const wUsage = Math.max(0, wCurr - wPrev);
  const wAmount = wUsage * wRate;

  const ePrev = Number(data.electricity_reading_prev ?? existing.electricity_reading_prev);
  const eCurr = Number(data.electricity_reading_curr ?? existing.electricity_reading_curr);
  const eRate = Number(data.electricity_rate ?? existing.electricity_rate);
  const eUsage = Math.max(0, eCurr - ePrev);
  const eAmount = eUsage * eRate;

  const totalAmount = wAmount + eAmount;

  db().prepare(`
    UPDATE utility_records SET
      water_reading_prev=?, water_reading_curr=?, water_usage=?, water_rate=?, water_amount=?,
      electricity_reading_prev=?, electricity_reading_curr=?, electricity_usage=?, electricity_rate=?, electricity_amount=?,
      total_amount=?, notes=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(wPrev, wCurr, wUsage, wRate, wAmount, ePrev, eCurr, eUsage, eRate, eAmount, totalAmount, data.notes ?? existing.notes, id);

  return db().prepare(`
    SELECT ur.*, r.name as room_name, t.name as tenant_name
    FROM utility_records ur JOIN rooms r ON ur.room_id = r.id
    JOIN leases l ON ur.lease_id = l.id JOIN tenants t ON l.tenant_id = t.id WHERE ur.id = ?
  `).get(id);
}

async function payUtility(id, data) {
  await ensureReady();
  const record = db().prepare('SELECT * FROM utility_records WHERE id = ?').get(id);
  if (!record) throw new Error('水电费记录不存在');
  db().prepare('UPDATE utility_records SET is_paid=1, paid_date=?, updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .run(data?.paid_date || new Date().toISOString().split('T')[0], id);
  return db().prepare(`
    SELECT ur.*, r.name as room_name, t.name as tenant_name
    FROM utility_records ur JOIN rooms r ON ur.room_id = r.id
    JOIN leases l ON ur.lease_id = l.id JOIN tenants t ON l.tenant_id = t.id WHERE ur.id = ?
  `).get(id);
}

async function deleteUtilityRecord(id) {
  await ensureReady();
  db().prepare('DELETE FROM utility_records WHERE id = ?').run(id);
  return { success: true };
}

// === Furniture ===
async function getFurniture(params = {}) {
  await ensureReady();
  let sql = `SELECT f.*, r.name as room_name FROM furniture_items f JOIN rooms r ON f.room_id = r.id WHERE 1=1`;
  const vals = [];
  if (params.room_id) { sql += ' AND f.room_id = ?'; vals.push(Number(params.room_id)); }
  if (params.category) { sql += ' AND f.category = ?'; vals.push(params.category); }
  sql += ' ORDER BY r.name, f.category, f.name';
  return db().prepare(sql).all(...vals);
}

async function createFurniture(data) {
  await ensureReady();
  const { room_id, name, category, quantity, purchase_date, purchase_price, condition, notes } = data;
  if (!room_id || !name) throw new Error('房间和物品名称为必填项');
  const result = db().prepare(`
    INSERT INTO furniture_items (room_id, name, category, quantity, purchase_date, purchase_price, condition, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(room_id, name, category || '其他', quantity || 1, purchase_date || null, purchase_price || 0, condition || 'good', notes || '');
  return db().prepare(`
    SELECT f.*, r.name as room_name FROM furniture_items f JOIN rooms r ON f.room_id = r.id WHERE f.id = ?
  `).get(result.lastInsertRowid);
}

async function updateFurniture(id, data) {
  await ensureReady();
  const existing = db().prepare('SELECT * FROM furniture_items WHERE id = ?').get(id);
  if (!existing) throw new Error('物品不存在');
  db().prepare(`
    UPDATE furniture_items SET
      room_id=?, name=?, category=?, quantity=?, purchase_date=?, purchase_price=?, condition=?, notes=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    data.room_id ?? existing.room_id, data.name ?? existing.name, data.category ?? existing.category,
    data.quantity ?? existing.quantity, data.purchase_date ?? existing.purchase_date,
    data.purchase_price ?? existing.purchase_price, data.condition ?? existing.condition,
    data.notes ?? existing.notes, id
  );
  return db().prepare(`
    SELECT f.*, r.name as room_name FROM furniture_items f JOIN rooms r ON f.room_id = r.id WHERE f.id = ?
  `).get(id);
}

async function deleteFurniture(id) {
  await ensureReady();
  db().prepare('DELETE FROM furniture_items WHERE id = ?').run(id);
  return { success: true };
}

export const localApi = {
  getStats,
  getRooms,
  createRoom,
  updateRoom,
  deleteRoom,
  getTenants,
  createTenant,
  updateTenant,
  deleteTenant,
  getLeases,
  getActiveLeases,
  createLease,
  checkoutLease,
  getRentRecords,
  createRentRecord,
  batchCreateRent,
  payRent,
  getUtilityRecords,
  getPrevReading,
  createUtilityRecord,
  updateUtilityRecord,
  payUtility,
  deleteUtilityRecord,
  getFurniture,
  createFurniture,
  updateFurniture,
  deleteFurniture,
};
