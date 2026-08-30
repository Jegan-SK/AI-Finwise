import { Router } from 'express';
import multer from 'multer';
import { db, nextId } from '../db.js';
import { parseBankStatementCSV } from '../services/csvParser.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'text/csv' && !file.originalname.toLowerCase().endsWith('.csv')) {
      return cb(new Error('Only .csv files are accepted'));
    }
    cb(null, true);
  }
});

const router = Router();

// POST /api/statements/upload  (multipart/form-data, field name: "statement")
router.post('/upload', upload.single('statement'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded under the "statement" field' });
    }

    const rawText = req.file.buffer.toString('utf-8');
    const { transactions, monthCount } = parseBankStatementCSV(rawText);

    if (transactions.length === 0) {
      return res.status(422).json({ error: 'No valid transaction rows found. Expected columns: date, description, amount.' });
    }

    const data = db.get();

    // Replace any previously uploaded transactions for this user — a fresh
    // upload represents the current source of truth for the twin.
    data.transactions = data.transactions.filter((t) => t.userId !== req.user.id);

    const stored = transactions.map((t) => ({
      id: nextId('txn'),
      userId: req.user.id,
      source: 'csv_upload',
      ...t
    }));
    data.transactions.push(...stored);
    await db.save(data);

    res.status(201).json({
      transactionCount: stored.length,
      monthsCovered: monthCount
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/statements/transactions — raw parsed transactions for this user
router.get('/transactions', (req, res) => {
  const data = db.get();
  const transactions = data.transactions.filter((t) => t.userId === req.user.id);
  res.json({ transactions });
});

export default router;
