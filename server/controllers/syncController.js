const { Op } = require('sequelize');
const { Group, GroupMember, Transaction } = require('../models');
const { runAtomic } = require('../lib/runAtomic');
const { generateInviteCode, requireMember } = require('../lib/groupHelpers');
const idem = require('../lib/idempotencyCache');
const { validateSplits } = require('../lib/splits');
const { SYNC_LIMIT_DEFAULT, SYNC_LIMIT_MAX, ROLES } = require('../lib/constants');

async function upsertTransaction(userId, op, t) {
  const cached = idem.get(userId, op.clientId);
  if (cached) return cached;

  const [row, created] = await Transaction.findOrCreate({
    where: { clientId: op.clientId, payerId: userId },
    defaults: {
      clientId: op.clientId,
      groupId: op.groupId,
      type: op.type || 'expense',
      payerId: userId,
      payeeId: op.payeeId || null,
      amount: op.amount,
      description: op.description || '',
      splitMode: op.splitMode || 'equal',
      splits: op.splits || [],
      status: op.status || 'pending',
      occurredAt: op.occurredAt ? new Date(op.occurredAt) : new Date(),
    },
    transaction: t,
  });

  if (!created && op.mutated) {
    await row.update({
      description: op.description ?? row.description,
      amount: op.amount ?? row.amount,
      splits: op.splits ?? row.splits,
      splitMode: op.splitMode ?? row.splitMode,
      status: op.status ?? row.status,
      deletedAt: op.deleted ? new Date() : row.deletedAt,
    }, { transaction: t });
  }

  idem.set(userId, op.clientId, row.id);
  return row.id;
}

async function sync(req, res) {
  const userId = req.userId;
  const { push = [], groupIds, cursor } = req.body || {};
  const limit = Math.min(Number(req.body?.limit || SYNC_LIMIT_DEFAULT), SYNC_LIMIT_MAX);

  const accepted = [];
  if (Array.isArray(push) && push.length > 0) {
    await runAtomic(async (t) => {
      for (const op of push) {
        if (!op?.clientId || !op?.groupId) continue;
        const membership = await GroupMember.findOne({
          where: { groupId: op.groupId, userId }, transaction: t,
        });
        if (!membership) continue;

        if ((op.type || 'expense') === 'expense') {
          const splitErr = validateSplits(op.splits, op.amount);
          if (splitErr) {
            accepted.push({ clientId: op.clientId, error: splitErr });
            continue;
          }
          const splitUserIds = [...new Set(op.splits.map(s => s.userId))];
          const members = await GroupMember.findAll({
            where: { groupId: op.groupId, userId: { [Op.in]: splitUserIds } },
            transaction: t,
          });
          if (members.length !== splitUserIds.length) {
            accepted.push({ clientId: op.clientId, error: 'split user is not a group member' });
            continue;
          }
        }

        const id = await upsertTransaction(userId, op, t);
        accepted.push({ clientId: op.clientId, serverId: id });
      }
    });
  }

  const memberships = await GroupMember.findAll({ where: { userId } });
  const userGroupIds = memberships.map(m => m.groupId);
  const filterGroupIds = Array.isArray(groupIds) && groupIds.length > 0
    ? groupIds.filter(g => userGroupIds.includes(g))
    : userGroupIds;

  const where = { groupId: { [Op.in]: filterGroupIds } };
  if (cursor) where.updatedAt = { [Op.gt]: new Date(cursor) };

  const rows = await Transaction.findAll({
    where,
    order: [['updatedAt', 'ASC'], ['id', 'ASC']],
    limit: limit + 1,
  });
  const hasMore = rows.length > limit;
  const pulled = rows.slice(0, limit);
  const nextCursor = pulled.length ? pulled[pulled.length - 1].updatedAt.toISOString() : cursor || null;

  res.json({
    accepted,
    pulled,
    hasMore,
    cursor: nextCursor,
    serverTime: new Date().toISOString(),
  });
}

async function createOrJoinGroup(req, res) {
  const userId = req.userId;
  const { action, name, inviteCode } = req.body || {};
  if (action === 'join') {
    if (!inviteCode) return res.status(400).json({ error: 'inviteCode required' });
    const group = await Group.findOne({ where: { inviteCode: inviteCode.toUpperCase() } });
    if (!group || group.archivedAt) return res.status(404).json({ error: 'Group not found' });
    const existing = await GroupMember.findOne({ where: { groupId: group.id, userId } });
    if (existing) return res.json({ group, joined: true });
    await GroupMember.create({ groupId: group.id, userId, role: ROLES.MEMBER });
    return res.status(201).json({ group, joined: true });
  }

  if (!name || !name.trim()) return res.status(400).json({ error: 'name required' });
  const group = await runAtomic(async (t) => {
    const g = await Group.create({
      name: name.trim(),
      inviteCode: generateInviteCode(),
      adminId: userId,
    }, { transaction: t });
    await GroupMember.create({ groupId: g.id, userId, role: ROLES.ADMIN }, { transaction: t });
    return g;
  });
  res.status(201).json({ group });
}

async function listGroups(req, res) {
  const userId = req.userId;
  const memberships = await GroupMember.findAll({
    where: { userId },
    include: [{ model: Group }],
  });
  const groups = memberships
    .filter(m => m.Group && !m.Group.archivedAt)
    .map(m => ({
      id: m.Group.id,
      name: m.Group.name,
      inviteCode: m.Group.inviteCode,
      adminId: m.Group.adminId,
      role: m.role,
    }));
  res.json({ groups });
}

module.exports = { sync, createOrJoinGroup, listGroups, requireMember };
