import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { ready } from './db.js';
import roomsRouter from './routes/rooms.js';
import tenantsRouter from './routes/tenants.js';
import leasesRouter from './routes/leases.js';
import rentRouter from './routes/rent.js';
import utilityRouter from './routes/utility.js';
import furnitureRouter from './routes/furniture.js';
import dashboardRouter from './routes/dashboard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use('/api/rooms', roomsRouter);
app.use('/api/tenants', tenantsRouter);
app.use('/api/leases', leasesRouter);
app.use('/api/rent-records', rentRouter);
app.use('/api/utility-records', utilityRouter);
app.use('/api/furniture', furnitureRouter);
app.use('/api/dashboard', dashboardRouter);

const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));
app.get('*', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.use((err, _req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ error: err.message || '服务器内部错误' });
});

ready.then(() => {
  app.listen(PORT, () => {
    console.log(`服务器已启动: http://localhost:${PORT}`);
  });
});
