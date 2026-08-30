import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import { db } from '../db.js';
import { buildTwin } from '../services/twinBuilder.js';

const router = Router();

// Reads GEMINI_API_KEY from the environment automatically — set it in
// your .env / process environment, never hardcode it here.
const ai = new GoogleGenAI({});

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';

// Cap how much client-supplied history we forward per request, both to
// bound token usage and because the client is untrusted input.
const MAX_HISTORY_TURNS = 10;
const MAX_MESSAGE_LENGTH = 2000;

function twinContext(twin, profile) {
  const breakdownLine = twin.breakdown
    .map((b) => `${b.label}: ₹${b.amount}`)
    .join(', ');

  let profileLines = '';
  if (profile && (profile.salary?.amount || profile.loans?.length || profile.assets?.length)) {
    const loanLines = (profile.loans || [])
      .map((l) => `  - ${l.label}: principal ₹${l.principal}, EMI ₹${l.emi}/month, ${l.tenureRemainingMonths} months remaining`)
      .join('\n');
    const assetLines = (profile.assets || [])
      .map((a) => {
        const income = a.monthlyIncome ? `, generating ₹${a.monthlyIncome}/month (included in income above)` : ', not currently generating monthly income';
        return `  - ${a.label} [${a.type || 'other'}]: worth ₹${a.value}${income}`;
      })
      .join('\n');

    profileLines = `

The user has also personally declared the following (treat this as ground truth, more reliable than any estimated figures):
- Salary: ₹${profile.salary?.amount || 0} (${profile.salary?.frequency || 'monthly'})
${loanLines ? `- Loans:\n${loanLines}` : '- No declared loans'}
${assetLines ? `- Assets:\n${assetLines}` : '- No declared assets'}
- Net worth (assets minus all debt): ₹${twin.netWorth}`;
  }

  return `Here is the user's current financial twin snapshot (all figures in INR):
- Balance: ₹${twin.balance}
- Monthly income: ₹${twin.income}
- Monthly expenses: ₹${twin.expenses}
- Monthly savings: ₹${twin.savings} (${twin.savingsRate}% savings rate)
- Outstanding debt: ₹${twin.debt}
- Emergency fund: ₹${twin.emergencyFund} (covers ${twin.runwayMonths} months of expenses)
- Monthly subscriptions: ₹${twin.subscriptions}
- Spending breakdown: ${breakdownLine}
- Data source: ${twin.dataSource}${profileLines}

Existing system-generated insights:
${twin.insights.map((i) => `- ${i}`).join('\n')}`;
}

const SYSTEM_PROMPT = `You are the FINWISE financial assistant, embedded in a personal finance app. You help the user understand their "financial twin" — a snapshot of their income, expenses, savings, debt, loans, and assets — and answer questions about their money in plain, concrete language.

Rules:
- Base answers on the twin data and declared personal info provided below. If something isn't in the data, say so rather than guessing.
- Keep answers concise — a few sentences or a short list, not an essay.
- Use ₹ for currency.
- This is general financial education, not licensed financial advice. For big irreversible decisions (large loans, investment products, tax filings), suggest the user also speak to a qualified advisor.
- Be warm but direct. Skip filler like "Great question!".`;

// POST /api/chat { message, history? }
// history: optional array of { role: 'user' | 'assistant', content: string },
// most-recent-last, as kept by the frontend widget (in-memory, per session).
router.post('/', async (req, res, next) => {
  try {
    const { message, history } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ error: `message must be under ${MAX_MESSAGE_LENGTH} characters` });
    }

    const data = db.get();
    const accounts = data.accounts.filter((a) => a.userId === req.user.id);
    const transactions = data.transactions.filter((t) => t.userId === req.user.id);
    const profile = data.profile.find((p) => p.userId === req.user.id) || null;
    const twin = buildTwin({ accounts, transactions, profile });

    // Gemini uses role "model" instead of "assistant", and wraps text in
    // a "parts" array rather than a plain string.
    const priorTurns = Array.isArray(history)
      ? history
          .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
          .slice(-MAX_HISTORY_TURNS)
          .map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content.slice(0, MAX_MESSAGE_LENGTH) }]
          }))
      : [];

    const contents = [...priorTurns, { role: 'user', parts: [{ text: message }] }];

    const response = await ai.models.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction: `${SYSTEM_PROMPT}\n\n${twinContext(twin, profile)}`,
        maxOutputTokens: 500
      }
    });

    const reply = (response.text || '').trim();

    if (!reply) {
      throw new Error('Empty response from model');
    }

    res.json({ reply });
  } catch (err) {
    console.error('Chat request failed:', err);
    const wrapped = new Error('The assistant is temporarily unavailable. Please try again.');
    wrapped.status = 502;
    next(wrapped);
  }
});

export default router;