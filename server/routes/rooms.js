import { Router } from 'express';
import db from '../db.js';

const router = Router();

router.get('/', (_req, res) => {
  const rooms = db.prepare(`
    SELECT r.*, t.name as tenant_name
    FROM rooms r
    LEFT JOIN leases l ON r.id = l.room_id AND l.end_date IS NULL
    LEFT JOIN tenants t ON l.tenant_id = t.id
    ORDER BY r.name
  `).all();
  res.json(rooms);
});

router.get('/:id', (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  if (!room) return res.status(404).json({ error: '房间不存在' });
  res.json(room);
});

router.post('/', (req, res) => {
  const { name, floor, area, status, description } = req.body;
  if (!name) return res.status(400).json({ error: '房间名称不能为空' });
  const result = db.prepare(
    'INSERT INTO rooms (name, floor, area, status, description) VALUES (?, ?, ?, ?, ?)'
  ).run(name, floor || '', area || 0, status || 'vacant', description || '');
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(room);
});

router.put('/:id', (req, res) => {
  const { name, floor, area, status, description } = req.body;
  const existing = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '房间不存在' });
  db.prepare(`
    UPDATE rooms SET name=?, floor=?, area=?, status=?, description=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    name ?? existing.name, floor ?? existing.floor, area ?? existing.area,
    status ?? existing.status, description ?? existing.description, req.params.id
  );
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  res.json(room);
});

router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '房间不存在' });
  const activeLease = db.prepare('SELECT id FROM leases WHERE room_id = ? AND end_date IS NULL').get(req.params.id);
  if (activeLease) return res.status(400).json({ error: '该房间有活跃租约，无法删除' });
  db.prepare('DELETE FROM rooms WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
