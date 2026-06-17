import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fragmentRouter } from './controllers/fragmentController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/fragments', fragmentRouter);

const modelsDir = path.resolve(__dirname, '../public/models');
app.use('/models', express.static(modelsDir));

const publicDir = path.resolve(__dirname, '../public');
app.use(express.static(publicDir));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'archaeology-3d-snap-api', timestamp: Date.now() });
});

export default app;
