// Parses a simple bank-statement CSV (date, description, amount) into
// normalized transaction records. No external CSV library is used so the
// service has zero extra runtime dependencies for this fairly simple format.

const CATEGORY_RULES = [
  { category: 'Rent & loans', pattern: /rent|emi|loan/i },
  { category: 'Food', pattern: /food|swiggy|zomato|restaurant|grocery/i },
  { category: 'Transport', pattern: /uber|ola|fuel|petrol|transport/i },
  { category: 'Subscriptions', pattern: /netflix|spotify|prime|subscription/i }
];

function categorize(description = '') {
  const match = CATEGORY_RULES.find((rule) => rule.pattern.test(description));
  return match ? match.category : 'Other';
}

function splitCsvLine(line) {
  // Handles simple comma-separated values; does not support quoted commas.
  return line.split(',').map((cell) => cell.trim());
}

export function parseBankStatementCSV(rawText) {
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { transactions: [], monthCount: 1 };
  }

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = header.findIndex((h) => h.includes('date'));
  const amountIdx = header.findIndex((h) => h.includes('amount'));
  const descIdx = header.findIndex((h) => h.includes('desc') || h.includes('narration') || h.includes('particular'));

  if (amountIdx === -1) {
    throw new Error('CSV must include an "amount" column');
  }

  const transactions = [];
  const months = new Set();

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const amountRaw = cols[amountIdx];
    if (amountRaw === undefined) continue;

    const amount = parseFloat(amountRaw.replace(/[^0-9.\-]/g, ''));
    if (Number.isNaN(amount)) continue;

    const date = dateIdx !== -1 ? cols[dateIdx] : null;
    const description = descIdx !== -1 ? cols[descIdx] : (cols.find((c, idx) => idx !== amountIdx && idx !== dateIdx) || 'Transaction');

    if (date) {
      const monthKey = date.slice(0, 7);
      if (monthKey) months.add(monthKey);
    }

    transactions.push({
      date: date || null,
      description,
      amount,
      category: categorize(description)
    });
  }

  return { transactions, monthCount: Math.max(months.size, 1) };
}
