import { Router } from 'express';
import { db, nextId } from '../db.js';
import { fetchMockAccountData, SUPPORTED_ACCOUNT_TYPES } from '../services/mockProviders.js';

const router = Router();

// GET /api/accounts — list this user's connected sources
router.get('/', (req, res) => {
  const data = db.get();
  const accounts = data.accounts.filter((a) => a.userId === req.user.id);
  res.json({ accounts, supportedTypes: SUPPORTED_ACCOUNT_TYPES });
});

// POST /api/accounts/connect { type: 'bank' | 'card' | 'invest' | 'loan' }
// Mirrors what a real Account Aggregator consent + fetch flow would return.
router.post('/connect', async (req, res, next) => {
  try {
    const { type } = req.body;
    if (!SUPPORTED_ACCOUNT_TYPES.includes(type)) {
      return res.status(400).json({ error: `type must be one of ${SUPPORTED_ACCOUNT_TYPES.join(', ')}` });
    }

    const { provider, snapshot } = fetchMockAccountData(type);

    const data = db.get();
    const existing = data.accounts.find((a) => a.userId === req.user.id && a.type === type);
    if (existing) {
      existing.snapshot = snapshot;
      existing.connectedAt = new Date().toISOString();
    } else {
      data.accounts.push({
        id: nextId('acct'),
        userId: req.user.id,
        type,
        provider,
        snapshot,
        connectedAt: new Date().toISOString()
      });
    }
    await db.save(data);

    res.status(201).json({ type, provider, snapshot });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/accounts/:type — disconnect a source
router.delete('/:type', async (req, res, next) => {
  try {
    const { type } = req.params;
    const data = db.get();
    const before = data.accounts.length;
    data.accounts = data.accounts.filter((a) => !(a.userId === req.user.id && a.type === type));
    if (data.accounts.length === before) {
      return res.status(404).json({ error: `No connected ${type} account found` });
    }
    await db.save(data);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
