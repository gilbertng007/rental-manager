import { Router } from 'express';
import db from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const { room_id, category } = req.query;
  let sql = `
    SELECT f.*, r.name as room_name
    FROM furniture_items f
    JOIN rooms r ON f.room_id = r.id
    WHERE 1=1
  `;
  const params = [];

  if (room_id) { sql += ' AND f.room_id = ?'; params.push(Number(room_id)); }
  if (category) { sql += ' AND f.category = ?'; params.push(category); }

  sql += ' ORDER BY r.name, f.category, f.name';
  const items = db.prepare(sql).all(...params);
  res.json(items);
});

router.post('/', (req, res) => {
  const { room_id, name, category, quantity, purchase_date, purchase_price, condition, notes } = req.body;
  if (!room_id || !name) return res.status(400).json({ error: '房间和物品名称为必填项' });

  const result = db.prepare(`
    INSERT INTO furniture_items (room_id, name, category, quantity, purchase_date, purchase_price, condition, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(room_id, name, category || '其他', quantity || 1, purchase_date || null, purchase_price || 0, condition || 'good', notes || '');

  const item = db.prepare(`
    SELECT f.*, r.name as room_name FROM furniture_items f JOIN rooms r ON f.room_id = r.id WHERE f.id = ?
  `).get(result.lastInsertRowid);
  res.status(201).json(item);
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM furniture_items WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '物品不存在' });

  const { room_id, name, category, quantity, purchase_date, purchase_price, condition, notes } = req.body;
  db.prepare(`
    UPDATE furniture_items SET
      room_id=?, name=?, category=?, quantity=?, purchase_date=?, purchase_price=?, condition=?, notes=?,
      updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    room_id ?? existing.room_id, name ?? existing.name, category ?? existing.category,
    quantity ?? existing.quantity, purchase_date ?? existing.purchase_date,
    purchase_price ?? existing.purchase_price, condition ?? existing.condition,
    notes ?? existing.notes, req.params.id
  );

  const item = db.prepare(`
    SELECT f.*, r.name as room_name FROM furniture_items f JOIN rooms r ON f.room_id = r.id WHERE f.id = ?
  `).get(req.params.id);
  res.json(item);
});

router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM furniture_items WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: '物品不存在' });
  db.prepare('DELETE FROM furniture_items WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
