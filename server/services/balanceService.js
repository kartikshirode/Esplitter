const { Transaction, GroupMember, User } = require('../models');
const { toCents, fromCents } = require('../lib/splits');

function applyExpense(balances, tx) {
  const amountCents = toCents(tx.amount);
  const splits = Array.isArray(tx.splits) ? tx.splits : [];
  if (splits.length === 0) return;

  balances[tx.payerId] = (balances[tx.payerId] || 0) + amountCents;
  for (const s of splits) {
    balances[s.userId] = (balances[s.userId] || 0) - toCents(s.amount);
  }
}

function applyPayment(balances, tx) {
  if (!tx.payeeId) return;
  const amountCents = toCents(tx.amount);
  balances[tx.payerId] = (balances[tx.payerId] || 0) + amountCents;
  balances[tx.payeeId] = (balances[tx.payeeId] || 0) - amountCents;
}

async function computeGroupBalances(groupId) {
  const [members, txs] = await Promise.all([
    GroupMember.findAll({ where: { groupId }, include: [{ model: User, attributes: ['id', 'name', 'upiId'] }] }),
    Transaction.findAll({ where: { groupId, deletedAt: null } }),
  ]);

  const balances = {};
  for (const m of members) balances[m.userId] = 0;
  for (const t of txs) {
    if (t.type === 'expense') applyExpense(balances, t);
    else if (t.type === 'payment') applyPayment(balances, t);
  }

  return members.map(m => ({
    userId: m.userId,
    name: m.User?.name,
    upiId: m.User?.upiId,
    role: m.role,
    balance: fromCents(balances[m.userId] || 0),
  }));
}

module.exports = { computeGroupBalances };
