import { Router } from 'express';
import db from '../db.js';

const router = Router();

router.get('/', (_req, res) => {
  const tenants = db.prepare(`
    SELECT t.*, r.name as room_name, l.id as lease_id
    FROM tenants t
    LEFT JOIN leases l ON t.id = l.tenant_id AND l.end_date IS NULL
    LEFT JOIN rooms r ON l.room_id = r.id
    ORDER BY t.name
  `).all();
  res.json(tenants);
});

router.get('/:id', (req, res) => {
  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
  if (!tenant) return res.status(404).json({ error: '租客不存在' });
  res.json(tenant);
});

router.post('/', (req, res) => {
  const { name, phone, id_card, emergency_contact, emergency_phone, notes } = req.body;
  if (!name) return res.status(400).json({ error: '租客姓名不能为空' });
  const result = db.prepare(
    'INSERT INTO tenants (name, phone, id_card, emergency_contact, emergency_phone, notes) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(name, phone || '', id_card || '', emergency_contact || '', emergency_phone || '', notes || '');
  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(tenant);
});

router.put('/:id', (req, res) => {
  const { name, phone, id_card, emergency_contact, emergency_phone, notes } = req.body;
  const existing = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '租客不存在' });
  db.prepare(`
    UPDATE tenants SET name=?, phone=?, id_card=?, emergency_contact=?, emergency_phone=?, notes=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    name ?? existing.name, phone ?? existing.phone, id_card ?? existing.id_card,
    emergency_contact ?? existing.emergency_contact, emergency_phone ?? existing.emergency_phone,
    notes ?? existing.notes, req.params.id
  );
  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
  res.json(tenant);
});

router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM tenants WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '租客不存在' });
  const activeLease = db.prepare('SELECT id FROM leases WHERE tenant_id = ? AND end_date IS NULL').get(req.params.id);
  if (activeLease) return res.status(400).json({ error: '该租客有活跃租约，无法删除' });
  db.prepare('DELETE FROM tenants WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
