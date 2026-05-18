import { Router } from 'express';
import db from '../db.js';

const router = Router();

router.get('/stats', (_req, res) => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const roomStats = db.prepare(`
    SELECT
      COUNT(*) as total,
      COALESCE(SUM(CASE WHEN status = 'occupied' THEN 1 ELSE 0 END), 0) as occupied,
      COALESCE(SUM(CASE WHEN status = 'vacant' THEN 1 ELSE 0 END), 0) as vacant
    FROM rooms
  `).get();

  const rentStats = db.prepare(`
    SELECT
      COALESCE(SUM(rent_amount), 0) as total_due,
      COALESCE(SUM(rent_paid), 0) as total_paid,
      COUNT(*) as total_count,
      COALESCE(SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END), 0) as paid_count,
      COALESCE(SUM(CASE WHEN status = 'unpaid' THEN 1 ELSE 0 END), 0) as unpaid_count
    FROM rent_records
    WHERE year = ? AND month = ?
  `).get(year, month);

  const utilityStats = db.prepare(`
    SELECT
      COUNT(*) as total_count,
      COALESCE(SUM(CASE WHEN is_paid = 1 THEN 1 ELSE 0 END), 0) as paid_count,
      COALESCE(SUM(CASE WHEN is_paid = 0 THEN 1 ELSE 0 END), 0) as unpaid_count,
      COALESCE(SUM(total_amount), 0) as total_amount
    FROM utility_records
    WHERE year = ? AND month = ?
  `).get(year, month);

  const pendingRent = db.prepare(`
    SELECT rr.*, r.name as room_name, t.name as tenant_name
    FROM rent_records rr
    JOIN rooms r ON rr.room_id = r.id
    JOIN tenants t ON rr.tenant_id = t.id
    WHERE rr.year = ? AND rr.month = ? AND rr.status != 'paid'
    ORDER BY r.name
  `).all(year, month);

  const incomeTrend = db.prepare(`
    SELECT year, month, COALESCE(SUM(rent_paid), 0) as total_income
    FROM rent_records
    WHERE (year = ? AND month >= ?) OR (year = ? AND month <= ?)
    GROUP BY year, month
    ORDER BY year, month
  `).all(
    year - 1, month + 1,
    year, month
  );

  const monthlyIncome = [];
  for (let i = 5; i >= 0; i--) {
    let m = month - i;
    let y = year;
    if (m <= 0) { m += 12; y -= 1; }
    const found = incomeTrend.find(r => r.year === y && r.month === m);
    monthlyIncome.push({
      year: y,
      month: m,
      total_income: found ? found.total_income : 0,
      label: `${y}-${String(m).padStart(2, '0')}`
    });
  }

  res.json({
    room: roomStats,
    rent: { ...rentStats, pending: pendingRent },
    utility: utilityStats,
    incomeTrend: monthlyIncome
  });
});

export default router;
