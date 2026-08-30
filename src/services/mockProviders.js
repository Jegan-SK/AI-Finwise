// Stand-ins for real Account Aggregator / Plaid-style providers.
// In production, each of these would call an authorized third-party API
// (e.g. India's Account Aggregator framework, or Plaid/Finicity elsewhere)
// after the user completes an OAuth / consent flow, instead of returning
// canned data.

const PROVIDERS = {
  bank: {
    provider: 'MockBank Connect',
    snapshot: {
      balance: 124000,
      monthlyIncome: 65000,
      monthlyExpenses: 41200,
      recurringBills: 18000
    }
  },
  card: {
    provider: 'MockCard Aggregator',
    snapshot: {
      outstandingDebt: 45000,
      monthlySpend: 12800,
      creditLimit: 150000,
      minDuePercent: 5
    }
  },
  invest: {
    provider: 'MockInvest Feed',
    snapshot: {
      holdingsValue: 96000,
      monthlySip: 6000,
      xirr: 11.4
    }
  },
  loan: {
    provider: 'MockLoan Registry',
    snapshot: {
      outstandingPrincipal: 210000,
      emi: 8200,
      tenureRemainingMonths: 30
    }
  }
};

export function fetchMockAccountData(type) {
  const entry = PROVIDERS[type];
  if (!entry) {
    throw new Error(`Unsupported account type: ${type}`);
  }
  // Simulate light variance so repeated "connects" don't look identical.
  const jitter = (value) => Math.round(value * (0.95 + Math.random() * 0.1));
  const snapshot = Object.fromEntries(
    Object.entries(entry.snapshot).map(([k, v]) => [k, typeof v === 'number' ? jitter(v) : v])
  );
  return { provider: entry.provider, snapshot };
}

export const SUPPORTED_ACCOUNT_TYPES = Object.keys(PROVIDERS);
