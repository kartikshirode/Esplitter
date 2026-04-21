const { Transaction, GroupMember, User } = require('../models');

function toNumber(v) {
  return typeof v === 'number' ? v : Number(v);
}

function applyExpense(balances, tx) {
  const payerId = tx.payerId;
  const amount = toNumber(tx.amount);
  const splits = Array.isArray(tx.splits) ? tx.splits : [];
  if (splits.length === 0) return;

  balances[payerId] = (balances[payerId] || 0) + amount;
  for (const s of splits) {
    const share = toNumber(s.amount);
    balances[s.userId] = (balances[s.userId] || 0) - share;
  }
}

function applyPayment(balances, tx) {
  if (!tx.payeeId) return;
  const amount = toNumber(tx.amount);
  balances[tx.payerId] = (balances[tx.payerId] || 0) + amount;
  balances[tx.payeeId] = (balances[tx.payeeId] || 0) - amount;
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
    balance: Math.round((balances[m.userId] || 0) * 100) / 100,
  }));
}

module.exports = { computeGroupBalances };
