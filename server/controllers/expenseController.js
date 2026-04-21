const { Op } = require('sequelize');
const { randomUUID } = require('crypto');
const { Transaction, User, GroupMember } = require('../models');
const { requireMember } = require('../lib/groupHelpers');
const { computeGroupBalances } = require('../services/balanceService');
const { validateSplits } = require('../lib/splits');

async function assertSplitMembers(groupId, splits) {
  const ids = [...new Set(splits.map(s => s.userId))];
  const rows = await GroupMember.findAll({ where: { groupId, userId: { [Op.in]: ids } } });
  if (rows.length !== ids.length) {
    const err = new Error('One or more split users are not members of this group');
    err.status = 400;
    throw err;
  }
}

async function list(req, res) {
  const { groupId } = req.params;
  await requireMember(groupId, req.userId);
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const offset = Math.max(Number(req.query.offset || 0), 0);

  const { rows, count } = await Transaction.findAndCountAll({
    where: { groupId, deletedAt: null },
    include: [
      { model: User, as: 'payer', attributes: ['id', 'name'] },
      { model: User, as: 'payee', attributes: ['id', 'name'] },
    ],
    order: [['occurredAt', 'DESC'], ['id', 'DESC']],
    limit, offset,
  });

  res.json({ expenses: rows, total: count, limit, offset });
}

async function detail(req, res) {
  const { groupId, id } = req.params;
  await requireMember(groupId, req.userId);
  const row = await Transaction.findOne({
    where: { id, groupId, deletedAt: null },
    include: [
      { model: User, as: 'payer', attributes: ['id', 'name'] },
      { model: User, as: 'payee', attributes: ['id', 'name'] },
    ],
  });
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json({ expense: row });
}

async function create(req, res) {
  const userId = req.userId;
  const { groupId, amount, description, splits, splitMode, type, payeeId, occurredAt, clientId } = req.body;
  await requireMember(groupId, userId);
  await assertSplitMembers(groupId, splits);

  const row = await Transaction.create({
    clientId: clientId || randomUUID(),
    groupId,
    type: type || 'expense',
    payerId: userId,
    payeeId: payeeId || null,
    amount,
    description,
    splitMode: splitMode || 'equal',
    splits,
    occurredAt: occurredAt ? new Date(occurredAt) : new Date(),
  });
  res.status(201).json({ expense: row });
}

async function update(req, res) {
  const { id } = req.params;
  const row = await Transaction.findByPk(id);
  if (!row || row.deletedAt) return res.status(404).json({ error: 'Not found' });
  await requireMember(row.groupId, req.userId);
  if (row.payerId !== req.userId) return res.status(403).json({ error: 'Only payer may edit' });

  const { amount, description, splits, splitMode, status } = req.body;
  if (splits !== undefined) {
    const effectiveAmount = amount ?? Number(row.amount);
    const err = validateSplits(splits, effectiveAmount);
    if (err) return res.status(400).json({ error: err });
    await assertSplitMembers(row.groupId, splits);
  }
  await row.update({
    amount: amount ?? row.amount,
    description: description ?? row.description,
    splits: splits ?? row.splits,
    splitMode: splitMode ?? row.splitMode,
    status: status ?? row.status,
  });
  res.json({ expense: row });
}

async function remove(req, res) {
  const { id } = req.params;
  const row = await Transaction.findByPk(id);
  if (!row || row.deletedAt) return res.status(404).json({ error: 'Not found' });
  await requireMember(row.groupId, req.userId);
  if (row.payerId !== req.userId) return res.status(403).json({ error: 'Only payer may delete' });
  await row.update({ deletedAt: new Date() });
  res.json({ ok: true });
}

async function balances(req, res) {
  const { groupId } = req.params;
  await requireMember(groupId, req.userId);
  const result = await computeGroupBalances(groupId);
  res.json({ balances: result });
}

module.exports = { list, detail, create, update, remove, balances };
