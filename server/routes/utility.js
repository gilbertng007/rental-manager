import { Router } from 'express';
import db from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const { year, month, room_id } = req.query;
  let sql = `
    SELECT ur.*, r.name as room_name, t.name as tenant_name
    FROM utility_records ur
    JOIN rooms r ON ur.room_id = r.id
    JOIN leases l ON ur.lease_id = l.id
    JOIN tenants t ON l.tenant_id = t.id
    WHERE 1=1
  `;
  const params = [];

  if (year) { sql += ' AND ur.year = ?'; params.push(Number(year)); }
  if (month) { sql += ' AND ur.month = ?'; params.push(Number(month)); }
  if (room_id) { sql += ' AND ur.room_id = ?'; params.push(Number(room_id)); }

  sql += ' ORDER BY ur.year DESC, ur.month DESC, r.name';
  const records = db.prepare(sql).all(...params);
  res.json(records);
});

router.post('/', (req, res) => {
  const {
    lease_id, room_id, year, month,
    water_reading_prev, water_reading_curr, water_rate,
    electricity_reading_prev, electricity_reading_curr, electricity_rate,
    notes
  } = req.body;

  if (!lease_id || !room_id || !year || !month) {
    return res.status(400).json({ error: '租约、房间、年份和月份为必填项' });
  }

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
    const result = db.prepare(`
      INSERT INTO utility_records (
        lease_id, room_id, year, month,
        water_reading_prev, water_reading_curr, water_usage, water_rate, water_amount,
        electricity_reading_prev, electricity_reading_curr, electricity_usage, electricity_rate, electricity_amount,
        total_amount, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      lease_id, room_id, year, month,
      wPrev, wCurr, wUsage, wRate, wAmount,
      ePrev, eCurr, eUsage, eRate, eAmount,
      totalAmount, notes || ''
    );

    const record = db.prepare(`
      SELECT ur.*, r.name as room_name, t.name as tenant_name
      FROM utility_records ur
      JOIN rooms r ON ur.room_id = r.id
      JOIN leases l ON ur.lease_id = l.id
      JOIN tenants t ON l.tenant_id = t.id
      WHERE ur.id = ?
    `).get(result.lastInsertRowid);
    res.status(201).json(record);
  } catch (e) {
    if (e.message.includes('UNIQUE')) {
      return res.status(400).json({ error: '该租约该月份已有水电费记录' });
    }
    throw e;
  }
});

router.get('/prev-reading', (req, res) => {
  const { lease_id, year, month } = req.query;
  if (!lease_id || !year || !month) return res.json({});

  const prevYear = Number(month) === 1 ? Number(year) - 1 : Number(year);
  const prevMonth = Number(month) === 1 ? 12 : Number(month) - 1;

  const prev = db.prepare(`
    SELECT water_reading_curr, electricity_reading_curr
    FROM utility_records
    WHERE lease_id = ? AND year = ? AND month = ?
  `).get(lease_id, prevYear, prevMonth);

  res.json(prev || { water_reading_curr: 0, electricity_reading_curr: 0 });
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM utility_records WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '水电费记录不存在' });

  const {
    water_reading_prev, water_reading_curr, water_rate,
    electricity_reading_prev, electricity_reading_curr, electricity_rate,
    notes
  } = req.body;

  const wPrev = Number(water_reading_prev ?? existing.water_reading_prev);
  const wCurr = Number(water_reading_curr ?? existing.water_reading_curr);
  const wRate = Number(water_rate ?? existing.water_rate);
  const wUsage = Math.max(0, wCurr - wPrev);
  const wAmount = wUsage * wRate;

  const ePrev = Number(electricity_reading_prev ?? existing.electricity_reading_prev);
  const eCurr = Number(electricity_reading_curr ?? existing.electricity_reading_curr);
  const eRate = Number(electricity_rate ?? existing.electricity_rate);
  const eUsage = Math.max(0, eCurr - ePrev);
  const eAmount = eUsage * eRate;

  const totalAmount = wAmount + eAmount;

  db.prepare(`
    UPDATE utility_records SET
      water_reading_prev=?, water_reading_curr=?, water_usage=?, water_rate=?, water_amount=?,
      electricity_reading_prev=?, electricity_reading_curr=?, electricity_usage=?, electricity_rate=?, electricity_amount=?,
      total_amount=?, notes=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(wPrev, wCurr, wUsage, wRate, wAmount, ePrev, eCurr, eUsage, eRate, eAmount, totalAmount, notes ?? existing.notes, req.params.id);

  const record = db.prepare(`
    SELECT ur.*, r.name as room_name, t.name as tenant_name
    FROM utility_records ur
    JOIN rooms r ON ur.room_id = r.id
    JOIN leases l ON ur.lease_id = l.id
    JOIN tenants t ON l.tenant_id = t.id
    WHERE ur.id = ?
  `).get(req.params.id);
  res.json(record);
});

router.put('/:id/pay', (req, res) => {
  const record = db.prepare('SELECT * FROM utility_records WHERE id = ?').get(req.params.id);
  if (!record) return res.status(404).json({ error: '水电费记录不存在' });

  const { paid_date } = req.body;
  db.prepare('UPDATE utility_records SET is_paid = 1, paid_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(paid_date || new Date().toISOString().split('T')[0], req.params.id);

  const updated = db.prepare(`
    SELECT ur.*, r.name as room_name, t.name as tenant_name
    FROM utility_records ur
    JOIN rooms r ON ur.room_id = r.id
    JOIN leases l ON ur.lease_id = l.id
    JOIN tenants t ON l.tenant_id = t.id
    WHERE ur.id = ?
  `).get(req.params.id);
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM utility_records WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '记录不存在' });
  db.prepare('DELETE FROM utility_records WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
