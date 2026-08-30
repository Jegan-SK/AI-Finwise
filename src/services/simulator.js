/**
 * Projects two futures from a financial twin snapshot: one where the user
 * makes a given purchase/decision now, and one where they don't, over a
 * given time horizon. This mirrors the "fork" visualization in the frontend.
 */
export function simulateDecision(twin, { amount, months, label }) {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('amount must be a positive number');
  }
  if (!Number.isFinite(months) || months <= 0) {
    throw new Error('months must be a positive number');
  }

  const dontBuy = {
    path: 'dont_buy',
    label: `Don't buy`,
    projectedBalance: Math.round(twin.balance + twin.savings * months),
    totalSaved: Math.round(twin.savings * months),
    emergencyRunwayMonths: twin.runwayMonths,
    risk: 'low'
  };

  const spendableAboveEmergencyFund = Math.max(twin.balance - twin.emergencyFund, 0);
  const emergencyFundAfterSpend = Math.max(
    twin.emergencyFund - Math.max(amount - spendableAboveEmergencyFund, 0),
    0
  );
  const spendRunwayMonths = twin.expenses > 0
    ? +(emergencyFundAfterSpend / twin.expenses).toFixed(1)
    : 0;

  const projectedSpendBalance = Math.round(twin.balance - amount + twin.savings * months);
  const goalDelayMonths = twin.savings > 0 ? Math.ceil(amount / twin.savings) : months;

  let risk = 'low';
  if (spendRunwayMonths < 1.5 || projectedSpendBalance < 0) {
    risk = 'high';
  } else if (spendRunwayMonths < 3) {
    risk = 'medium';
  }

  const buy = {
    path: 'buy',
    label: label || 'Make the purchase',
    amount,
    projectedBalance: projectedSpendBalance,
    emergencyRunwayMonths: spendRunwayMonths,
    goalDelayMonths,
    risk
  };

  return {
    horizonMonths: months,
    baseline: {
      balance: twin.balance,
      monthlySavings: twin.savings
    },
    outcomes: { dontBuy, buy }
  };
}
