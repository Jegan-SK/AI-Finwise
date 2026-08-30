const SAMPLE_BASELINE = {
  balance: 124000,
  income: 65000,
  expenses: 41200,
  savings: 23800,
  debt: 45000,
  subscriptions: 2400,
  emergencyFund: 72000
};

const PALETTE = ['#7C86FF', '#35D0A0', '#F2B84B', '#F2645A', '#8991AC'];

/**
 * Builds a single "financial twin" snapshot for a user out of whatever
 * connected accounts, uploaded transactions, and declared profile info
 * (salary/loans/assets) currently exist. Falls back to illustrative sample
 * figures for anything not yet available, so the rest of the app always has
 * something sensible to render.
 */
export function buildTwin({ accounts = [], transactions = [], profile = null } = {}) {
  const byType = Object.fromEntries(accounts.map((a) => [a.type, a.snapshot]));

  let income = byType.bank?.monthlyIncome ?? SAMPLE_BASELINE.income;
  let expenses = byType.bank?.monthlyExpenses ?? SAMPLE_BASELINE.expenses;
  let balance = byType.bank?.balance ?? SAMPLE_BASELINE.balance;
  let debt = byType.card?.outstandingDebt ?? SAMPLE_BASELINE.debt;
  if (byType.loan?.outstandingPrincipal) {
    debt += byType.loan.outstandingPrincipal;
  }
  let emergencyFund = SAMPLE_BASELINE.emergencyFund;
  let subscriptions = SAMPLE_BASELINE.subscriptions;

  let breakdown = null;

  // If real transactions were uploaded, they take precedence over mock
  // account snapshots for expense/breakdown figures.
  if (transactions.length > 0) {
    const monthsSeen = new Set(
      transactions.filter((t) => t.date).map((t) => String(t.date).slice(0, 7))
    );
    const monthCount = Math.max(monthsSeen.size, 1);

    const totalIncome = transactions.filter((t) => t.amount >= 0).reduce((s, t) => s + t.amount, 0);
    const totalExpense = transactions.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);

    income = Math.round(totalIncome / monthCount);
    expenses = Math.round(totalExpense / monthCount);

    const categoryTotals = {};
    for (const t of transactions) {
      if (t.amount < 0) {
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + Math.abs(t.amount);
      }
    }
    const sub = categoryTotals['Subscriptions'];
    if (sub) subscriptions = Math.round(sub / monthCount);

    breakdown = Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([label, amount], idx) => ({
        label,
        amount: Math.round(amount / monthCount),
        color: PALETTE[idx % PALETTE.length]
      }));
  }

  // Declared profile info (from onboarding / the profile page) is the most
  // authoritative source available for income, loans, and assets — it
  // overrides mock-account and transaction-derived income, and adds on top
  // of (rather than replaces) any debt already known from connected accounts.
  let profileEmi = 0;
  let totalAssets = 0;
  let assetIncome = 0;

  if (profile) {
    if (profile.salary?.amount) {
      income = profile.salary.frequency === 'annual'
        ? Math.round(profile.salary.amount / 12)
        : Math.round(profile.salary.amount);
    }
    if (Array.isArray(profile.loans) && profile.loans.length > 0) {
      const declaredPrincipal = profile.loans.reduce((s, l) => s + (l.principal || 0), 0);
      profileEmi = profile.loans.reduce((s, l) => s + (l.emi || 0), 0);
      debt += declaredPrincipal;
    }
    if (Array.isArray(profile.assets) && profile.assets.length > 0) {
      totalAssets = profile.assets.reduce((s, a) => s + (a.value || 0), 0);
      // Assets that pay out (SIP/FD returns, rental income, dividends) are
      // real monthly cash flow, so they count toward income just like
      // salary does — an asset is only worth calling an "asset" if it can
      // contribute to what you earn, not just sit there as a number.
      assetIncome = profile.assets.reduce((s, a) => s + (a.monthlyIncome || 0), 0);
    }
  }

  if (assetIncome > 0) {
    income += assetIncome;
  }

  const savings = Math.max(income - expenses, 0);

  if (!breakdown) {
    breakdown = [
      { label: 'Rent & bills', amount: 22000, color: PALETTE[0] },
      { label: 'Food', amount: 9200, color: PALETTE[1] },
      { label: 'Transport', amount: 4600, color: PALETTE[2] },
      { label: 'Subscriptions', amount: subscriptions, color: PALETTE[3] },
      { label: 'Other', amount: Math.max(expenses - 22000 - 9200 - 4600 - subscriptions, 0), color: PALETTE[4] }
    ];
  }

  const runwayMonths = expenses > 0 ? +(emergencyFund / expenses).toFixed(1) : 0;
  const savingsRate = income > 0 ? +((savings / income) * 100).toFixed(1) : 0;
  const netWorth = totalAssets - debt;

  const twin = {
    balance,
    income,
    expenses,
    savings,
    debt,
    subscriptions,
    emergencyFund,
    runwayMonths,
    savingsRate,
    profileEmi,
    totalAssets,
    assetIncome,
    netWorth,
    hasProfile: Boolean(profile && (profile.salary?.amount || profile.loans?.length || profile.assets?.length)),
    breakdown,
    dataSource: transactions.length > 0 ? 'uploaded_statement' : (accounts.length > 0 ? 'connected_accounts' : 'sample')
  };

  twin.insights = buildInsights(twin);
  return twin;
}

function buildInsights(twin) {
  const insights = [];
  insights.push(`You currently save about ${twin.savingsRate}% of your monthly income.`);

  if (twin.runwayMonths < 3) {
    insights.push(`Your emergency fund covers ${twin.runwayMonths} months of expenses — below the usual 3-month cushion.`);
  } else {
    insights.push(`Your emergency fund covers ${twin.runwayMonths} months of expenses — a solid cushion.`);
  }

  if (twin.subscriptions) {
    insights.push(`Subscriptions run about ₹${twin.subscriptions.toLocaleString('en-IN')}/month — worth a periodic review.`);
  }

  if (twin.profileEmi > 0) {
    const emiShare = twin.income > 0 ? +((twin.profileEmi / twin.income) * 100).toFixed(1) : 0;
    insights.push(`Your declared loan EMIs total ₹${twin.profileEmi.toLocaleString('en-IN')}/month — about ${emiShare}% of your income.`);
  }

  if (twin.hasProfile && twin.totalAssets > 0) {
    insights.push(`Your declared assets total ₹${twin.totalAssets.toLocaleString('en-IN')}, putting your net worth at ₹${twin.netWorth.toLocaleString('en-IN')}.`);
  }

  if (twin.assetIncome > 0) {
    insights.push(`Your assets bring in about ₹${twin.assetIncome.toLocaleString('en-IN')}/month (SIP/FD returns, rent, etc.) — already folded into your income above.`);
  }

  if (twin.savings > 0) {
    const months = Math.ceil(twin.debt / twin.savings);
    insights.push(`At this savings rate, your ₹${twin.debt.toLocaleString('en-IN')} debt clears in roughly ${months} months if fully redirected toward it.`);
  } else {
    insights.push(`Expenses currently meet or exceed income — there's no monthly surplus to redirect toward debt or goals.`);
  }

  return insights;
}