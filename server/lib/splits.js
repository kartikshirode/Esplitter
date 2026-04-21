function toCents(n) {
  return Math.round(Number(n) * 100);
}

function fromCents(c) {
  return Math.round(c) / 100;
}

function sumCents(splits) {
  let total = 0;
  for (const s of splits) total += toCents(s.amount);
  return total;
}

function validateSplits(splits, amount) {
  if (!Array.isArray(splits) || splits.length === 0) return 'splits required';
  const seen = new Set();
  for (const s of splits) {
    if (!s || typeof s.userId !== 'string' || !s.userId) return 'split.userId required';
    if (seen.has(s.userId)) return `duplicate split for ${s.userId}`;
    seen.add(s.userId);
    if (typeof s.amount !== 'number' || !Number.isFinite(s.amount) || s.amount < 0)
      return 'split.amount must be a non-negative number';
  }
  const expected = toCents(amount);
  const actual = sumCents(splits);
  if (Math.abs(expected - actual) > splits.length) {
    return `splits sum ${fromCents(actual)} != amount ${fromCents(expected)}`;
  }
  return null;
}

function equalSplit(amount, userIds) {
  const totalCents = toCents(amount);
  const n = userIds.length;
  if (n === 0) return [];
  const base = Math.floor(totalCents / n);
  const remainder = totalCents - base * n;
  return userIds.map((userId, i) => ({
    userId,
    amount: fromCents(base + (i < remainder ? 1 : 0)),
  }));
}

function percentageSplit(amount, rows) {
  const totalCents = toCents(amount);
  const pctSum = rows.reduce((a, r) => a + Number(r.percentage || 0), 0);
  if (Math.abs(pctSum - 100) > 0.01) {
    throw new Error(`percentages sum to ${pctSum}, expected 100`);
  }
  const cents = rows.map(r => Math.round((totalCents * Number(r.percentage || 0)) / 100));
  const drift = totalCents - cents.reduce((a, c) => a + c, 0);
  if (cents.length > 0) cents[0] += drift;
  return rows.map((r, i) => ({ userId: r.userId, amount: fromCents(cents[i]) }));
}

module.exports = { toCents, fromCents, sumCents, validateSplits, equalSplit, percentageSplit };
