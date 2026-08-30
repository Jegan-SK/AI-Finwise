import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

// Assets that "multiply money" fall into a small set of familiar buckets.
// Anything else is filed under 'other' rather than rejected, so the UI
// never has to block a save over an unrecognized label.
const ASSET_TYPES = ['sip', 'fd', 'rental', 'stocks', 'other'];

function defaultProfile(userId) {
  return {
    userId,
    salary: { amount: 0, frequency: 'monthly' },
    loans: [],
    assets: [],
    updatedAt: null
  };
}

// GET /api/profile — the current user's personal financial info
router.get('/', (req, res) => {
  const data = db.get();
  const profile = data.profile.find((p) => p.userId === req.user.id) || defaultProfile(req.user.id);
  res.json({ profile });
});

// PUT /api/profile { salary?, loans?, assets? } — upsert; any field omitted is left unchanged
router.put('/', async (req, res, next) => {
  try {
    const { salary, loans, assets } = req.body;

    if (salary !== undefined) {
      if (typeof salary !== 'object' || typeof salary.amount !== 'number' || salary.amount < 0) {
        return res.status(400).json({ error: 'salary.amount must be a non-negative number' });
      }
      if (!['monthly', 'annual'].includes(salary.frequency)) {
        return res.status(400).json({ error: 'salary.frequency must be "monthly" or "annual"' });
      }
    }
    if (loans !== undefined && !Array.isArray(loans)) {
      return res.status(400).json({ error: 'loans must be an array' });
    }
    if (assets !== undefined && !Array.isArray(assets)) {
      return res.status(400).json({ error: 'assets must be an array' });
    }

    const data = db.get();
    let profile = data.profile.find((p) => p.userId === req.user.id);
    if (!profile) {
      profile = defaultProfile(req.user.id);
      data.profile.push(profile);
    }

    if (salary !== undefined) {
      profile.salary = { amount: Number(salary.amount) || 0, frequency: salary.frequency };
    }
    if (loans !== undefined) {
      profile.loans = loans.map((l, idx) => ({
        id: l.id || `loan_${idx}_${Date.now()}`,
        label: String(l.label || 'Loan').slice(0, 60),
        principal: Number(l.principal) || 0,
        emi: Number(l.emi) || 0,
        tenureRemainingMonths: Number(l.tenureRemainingMonths) || 0
      }));
    }
    if (assets !== undefined) {
      profile.assets = assets.map((a, idx) => ({
        id: a.id || `asset_${idx}_${Date.now()}`,
        label: String(a.label || 'Asset').slice(0, 60),
        // What kind of asset this is (SIP, FD, rental property, stocks, ...).
        type: ASSET_TYPES.includes(a.type) ? a.type : 'other',
        // Current value of the asset — still used for net worth.
        value: Number(a.value) || 0,
        // What it pays out per month (SIP/FD returns, rental income, dividends).
        // Not every asset generates one — an un-let property or a growth-only
        // SIP can leave this at 0 — but when it's set, the twin folds it
        // into monthly income rather than treating the asset as dead weight.
        monthlyIncome: Math.max(Number(a.monthlyIncome) || 0, 0)
      }));
    }
    profile.updatedAt = new Date().toISOString();

    await db.save(data);
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

export default router;