import { Router } from 'express';
import db from '../db.js';

const router = Router();

router.get('/', (_req, res) => {
  const leases = db.prepare(`
    SELECT l.*, r.name as room_name, t.name as tenant_name, t.phone as tenant_phone
    FROM leases l
    JOIN rooms r ON l.room_id = r.id
    JOIN tenants t ON l.tenant_id = t.id
    ORDER BY l.start_date DESC
  `).all();
  res.json(leases);
});

router.get('/active', (_req, res) => {
  const leases = db.prepare(`
    SELECT l.*, r.name as room_name, t.name as tenant_name, t.phone as tenant_phone
    FROM leases l
    JOIN rooms r ON l.room_id = r.id
    JOIN tenants t ON l.tenant_id = t.id
    WHERE l.end_date IS NULL
    ORDER BY r.name
  `).all();
  res.json(leases);
});

router.get('/:id', (req, res) => {
  const lease = db.prepare(`
    SELECT l.*, r.name as room_name, t.name as tenant_name, t.phone as tenant_phone
    FROM leases l
    JOIN rooms r ON l.room_id = r.id
    JOIN tenants t ON l.tenant_id = t.id
    WHERE l.id = ?
  `).get(req.params.id);
  if (!lease) return res.status(404).json({ error: '租约不存在' });
  res.json(lease);
});

router.post('/', (req, res) => {
  const { room_id, tenant_id, start_date, monthly_rent, deposit, notes } = req.body;
  if (!room_id || !tenant_id || !start_date || !monthly_rent) {
    return res.status(400).json({ error: '房间、租客、入住日期和月租金为必填项' });
  }

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(room_id);
  if (!room) return res.status(404).json({ error: '房间不存在' });
  if (room.status === 'occupied') return res.status(400).json({ error: '该房间已有租客' });

  const activeLease = db.prepare('SELECT id FROM leases WHERE tenant_id = ? AND end_date IS NULL').get(tenant_id);
  if (activeLease) return res.status(400).json({ error: '该租客已有活跃租约' });

  const result = db.prepare(`
    INSERT INTO leases (room_id, tenant_id, start_date, monthly_rent, deposit, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(room_id, tenant_id, start_date, monthly_rent, deposit || 0, notes || '');

  db.prepare('UPDATE rooms SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run('occupied', room_id);

  const startDate = new Date(start_date);
  const year = startDate.getFullYear();
  const month = startDate.getMonth() + 1;
  db.prepare(`
    INSERT OR IGNORE INTO rent_records (lease_id, room_id, tenant_id, year, month, rent_amount, status)
    VALUES (?, ?, ?, ?, ?, ?, 'unpaid')
  `).run(result.lastInsertRowid, room_id, tenant_id, year, month, monthly_rent);

  const lease = db.prepare(`
    SELECT l.*, r.name as room_name, t.name as tenant_name
    FROM leases l JOIN rooms r ON l.room_id = r.id JOIN tenants t ON l.tenant_id = t.id
    WHERE l.id = ?
  `).get(result.lastInsertRowid);
  res.status(201).json(lease);
});

router.put('/:id', (req, res) => {
  const { monthly_rent, deposit, notes } = req.body;
  const existing = db.prepare('SELECT * FROM leases WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '租约不存在' });
  db.prepare(`
    UPDATE leases SET monthly_rent=?, deposit=?, notes=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(
    monthly_rent ?? existing.monthly_rent, deposit ?? existing.deposit,
    notes ?? existing.notes, req.params.id
  );
  const lease = db.prepare(`
    SELECT l.*, r.name as room_name, t.name as tenant_name
    FROM leases l JOIN rooms r ON l.room_id = r.id JOIN tenants t ON l.tenant_id = t.id
    WHERE l.id = ?
  `).get(req.params.id);
  res.json(lease);
});

router.put('/:id/checkout', (req, res) => {
  const { end_date } = req.body;
  if (!end_date) return res.status(400).json({ error: '退租日期不能为空' });
  const lease = db.prepare('SELECT * FROM leases WHERE id = ?').get(req.params.id);
  if (!lease) return res.status(404).json({ error: '租约不存在' });
  if (lease.end_date) return res.status(400).json({ error: '该租约已退租' });

  db.prepare('UPDATE leases SET end_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(end_date, req.params.id);
  db.prepare('UPDATE rooms SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run('vacant', lease.room_id);

  res.json({ success: true });
});

router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM leases WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '租约不存在' });
  db.prepare('DELETE FROM leases WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
