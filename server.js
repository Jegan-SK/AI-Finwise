import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';

import authRoutes from './src/routes/auth.js';
import accountRoutes from './src/routes/accounts.js';
import statementRoutes from './src/routes/statements.js';
import twinRoutes from './src/routes/twin.js';
import simulateRoutes from './src/routes/simulate.js';
import chatRoutes from './src/routes/chat.js';
import profileRoutes from './src/routes/profile.js';
import { requireAuth } from './src/middleware/auth.js';
import { notFound, errorHandler } from './src/middleware/errorHandler.js';

if (!process.env.JWT_SECRET) {
  console.warn('⚠️  JWT_SECRET is not set — copy .env.example to .env and set a real secret before deploying.');
  process.env.JWT_SECRET = 'dev-only-insecure-secret';
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

app.get('/health', (req, res) => res.json({ status: 'ok', service: 'finwise-backend' }));

app.use('/api/auth', authRoutes);
app.use('/api/accounts', requireAuth, accountRoutes);
app.use('/api/statements', requireAuth, statementRoutes);
app.use('/api/twin', requireAuth, twinRoutes);
app.use('/api/simulate', requireAuth, simulateRoutes);
app.use('/api/chat', requireAuth, chatRoutes);
app.use('/api/profile', requireAuth, profileRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`FINWISE backend listening on http://localhost:${PORT}`);
});