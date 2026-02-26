import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import authRouter from './routes/auth.js';
import spaceRouter from './routes/space.js';
import filesRouter from './routes/files.js';
import publishRouter from './routes/publish.js';
import groupsRouter from './routes/groups.js';
import sitesRouter from './routes/sites.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ?? 3001;

// CORS – allow the Vite dev client and same-origin
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173';
app.use(cors({
  origin: [CLIENT_ORIGIN, 'http://localhost:3001'],
  credentials: true,
}));

app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Health
app.get('/api/health', (_req, res) => res.json({ status: 'healthy' }));

// API routes
app.use('/api/auth', authRouter);
app.use('/api/space', spaceRouter);
// /api/public/space/:slug -> forward to space router's /public/:slug
app.use('/api/public/space', (req, _res, next) => {
  req.url = `/public${req.url}`;
  next();
}, spaceRouter);
app.use('/api/files', filesRouter);
app.use('/api/publish', publishRouter);
app.use('/api/groups', groupsRouter);

// Sites (public)
app.use('/sites', sitesRouter);

// Serve built client in production
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`VibeSpace server running on http://localhost:${PORT}`);
});

export default app;
