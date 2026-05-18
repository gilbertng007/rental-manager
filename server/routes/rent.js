import { Router } from 'express';
import db from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const { year, month, room_id, status } = req.query;
  let sql = `
    SELECT rr.*, r.name as room_name, t.name as tenant_name
    FROM rent_records rr
    JOIN rooms r ON rr.room_id = r.id
    JOIN tenants t ON rr.tenant_id = t.id
    WHERE 1=1
  `;
  const params = [];

  if (year) { sql += ' AND rr.year = ?'; params.push(Number(year)); }
  if (month) { sql += ' AND rr.month = ?'; params.push(Number(month)); }
  if (room_id) { sql += ' AND rr.room_id = ?'; params.push(Number(room_id)); }
  if (status) { sql += ' AND rr.status = ?'; params.push(status); }

  sql += ' ORDER BY rr.year DESC, rr.month DESC, r.name';
  const records = db.prepare(sql).all(...params);
  res.json(records);
});

router.post('/', (req, res) => {
  const { lease_id, room_id, tenant_id, year, month, rent_amount, notes } = req.body;
  if (!lease_id || !room_id || !tenant_id || !year || !month || !rent_amount) {
    return res.status(400).json({ error: '必填项不完整' });
  }
  try {
    const result = db.prepare(`
      INSERT INTO rent_records (lease_id, room_id, tenant_id, year, month, rent_amount, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, 'unpaid', ?)
    `).run(lease_id, room_id, tenant_id, year, month, rent_amount, notes || '');
    const record = db.prepare(`
      SELECT rr.*, r.name as room_name, t.name as tenant_name
      FROM rent_records rr JOIN rooms r ON rr.room_id = r.id JOIN tenants t ON rr.tenant_id = t.id
      WHERE rr.id = ?
    `).get(result.lastInsertRowid);
    res.status(201).json(record);
  } catch (e) {
    if (e.message.includes('UNIQUE')) {
      return res.status(400).json({ error: '该租约该月份已有租金记录' });
    }
    throw e;
  }
});

router.post('/batch', (req, res) => {
  const { year, month } = req.body;
  if (!year || !month) return res.status(400).json({ error: '年份和月份为必填项' });

  const activeLeases = db.prepare(`
    SELECT * FROM leases WHERE end_date IS NULL
  `).all();

  let created = 0;
  const insert = db.prepare(`
    INSERT OR IGNORE INTO rent_records (lease_id, room_id, tenant_id, year, month, rent_amount, status)
    VALUES (?, ?, ?, ?, ?, ?, 'unpaid')
  `);

  const tx = db.transaction(() => {
    for (const lease of activeLeases) {
      const result = insert.run(lease.id, lease.room_id, lease.tenant_id, year, month, lease.monthly_rent);
      if (result.changes > 0) created++;
    }
  });
  tx();

  res.json({ created, message: `成功生成了 ${created} 条租金记录` });
});

router.put('/:id/pay', (req, res) => {
  const { rent_paid, paid_date } = req.body;
  const record = db.prepare('SELECT * FROM rent_records WHERE id = ?').get(req.params.id);
  if (!record) return res.status(404).json({ error: '租金记录不存在' });

  const paid = Number(rent_paid) || 0;
  let status = 'unpaid';
  if (paid >= record.rent_amount) {
    status = 'paid';
  } else if (paid > 0) {
    status = 'partial';
  }

  db.prepare(`
    UPDATE rent_records SET rent_paid=?, paid_date=?, status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(paid, paid_date || null, status, req.params.id);

  const updated = db.prepare(`
    SELECT rr.*, r.name as room_name, t.name as tenant_name
    FROM rent_records rr JOIN rooms r ON rr.room_id = r.id JOIN tenants t ON rr.tenant_id = t.id
    WHERE rr.id = ?
  `).get(req.params.id);
  res.json(updated);
});

export default router;
