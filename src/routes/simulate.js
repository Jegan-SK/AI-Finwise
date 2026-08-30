import { Router } from 'express';
import { db, nextId } from '../db.js';
import { buildTwin } from '../services/twinBuilder.js';
import { simulateDecision } from '../services/simulator.js';

const router = Router();

// POST /api/simulate { label, amount, months }
router.post('/', async (req, res, next) => {
  try {
    const { label, amount, months } = req.body;
    const parsedAmount = Number(amount);
    const parsedMonths = Number(months);

    const data = db.get();
    const accounts = data.accounts.filter((a) => a.userId === req.user.id);
    const transactions = data.transactions.filter((t) => t.userId === req.user.id);
    const profile = data.profile.find((p) => p.userId === req.user.id) || null;
    const twin = buildTwin({ accounts, transactions, profile });

    const result = simulateDecision(twin, {
      amount: parsedAmount,
      months: parsedMonths,
      label
    });

    const record = {
      id: nextId('sim'),
      userId: req.user.id,
      label: label || 'Untitled decision',
      amount: parsedAmount,
      months: parsedMonths,
      result,
      createdAt: new Date().toISOString()
    };
    data.simulations.push(record);
    await db.save(data);

    res.status(201).json({ simulation: record });
  } catch (err) {
    err.status = 400;
    next(err);
  }
});

// GET /api/simulate/history — past simulations for this user, most recent first
router.get('/history', (req, res) => {
  const data = db.get();
  const simulations = data.simulations
    .filter((s) => s.userId === req.user.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ simulations });
});

export default router;