const { Group, GroupMember, JoinRequest, User } = require('../models');
const { generateInviteCode, requireAdmin, requireMember } = require('../lib/groupHelpers');
const { runAtomic } = require('../lib/runAtomic');
const { ROLES, REQUEST_STATUS } = require('../lib/constants');

async function detail(req, res) {
  const { id } = req.params;
  await requireMember(id, req.userId);
  const group = await Group.findByPk(id, {
    include: [{
      model: GroupMember,
      include: [{ model: User, attributes: ['id', 'name', 'email', 'upiId'] }],
    }],
  });
  if (!group) return res.status(404).json({ error: 'Not found' });
  res.json({ group });
}

async function update(req, res) {
  const { id } = req.params;
  await requireAdmin(id, req.userId);
  const group = await Group.findByPk(id);
  if (!group) return res.status(404).json({ error: 'Not found' });
  const { name } = req.body;
  if (name) await group.update({ name: String(name).trim() });
  res.json({ group });
}

async function remove(req, res) {
  const { id } = req.params;
  await requireAdmin(id, req.userId);
  await runAtomic(async (t) => {
    await GroupMember.destroy({ where: { groupId: id }, transaction: t });
    await JoinRequest.destroy({ where: { groupId: id }, transaction: t });
    await Group.destroy({ where: { id }, transaction: t });
  });
  res.json({ ok: true });
}

async function archive(req, res) {
  const { id } = req.params;
  await requireAdmin(id, req.userId);
  const group = await Group.findByPk(id);
  if (!group) return res.status(404).json({ error: 'Not found' });
  await group.update({ archivedAt: new Date() });
  res.json({ group });
}

async function rotateCode(req, res) {
  const { id } = req.params;
  await requireAdmin(id, req.userId);
  const group = await Group.findByPk(id);
  if (!group) return res.status(404).json({ error: 'Not found' });
  await group.update({ inviteCode: generateInviteCode() });
  res.json({ group });
}

async function transferAdmin(req, res) {
  const { id } = req.params;
  const { toUserId } = req.body;
  await requireAdmin(id, req.userId);
  await runAtomic(async (t) => {
    const target = await GroupMember.findOne({ where: { groupId: id, userId: toUserId }, transaction: t });
    if (!target) { const e = new Error('Target is not a member'); e.status = 400; throw e; }
    await GroupMember.update({ role: ROLES.MEMBER }, { where: { groupId: id, userId: req.userId }, transaction: t });
    await target.update({ role: ROLES.ADMIN }, { transaction: t });
    await Group.update({ adminId: toUserId }, { where: { id }, transaction: t });
  });
  res.json({ ok: true });
}

async function removeMember(req, res) {
  const { id, userId } = req.params;
  await requireAdmin(id, req.userId);
  if (userId === req.userId) return res.status(400).json({ error: 'Use transfer-admin first' });
  const count = await GroupMember.destroy({ where: { groupId: id, userId } });
  if (!count) return res.status(404).json({ error: 'Member not found' });
  res.json({ ok: true });
}

async function leave(req, res) {
  const { id } = req.params;
  const membership = await requireMember(id, req.userId);
  if (membership.role === ROLES.ADMIN) {
    return res.status(400).json({ error: 'Admin must transfer role before leaving' });
  }
  await membership.destroy();
  res.json({ ok: true });
}

async function listRequests(req, res) {
  const { id } = req.params;
  await requireAdmin(id, req.userId);
  const requests = await JoinRequest.findAll({
    where: { groupId: id, status: REQUEST_STATUS.PENDING },
    include: [{ model: User, attributes: ['id', 'name', 'email'] }],
  });
  res.json({ requests });
}

async function approveRequest(req, res) {
  const { id, requestId } = req.params;
  await requireAdmin(id, req.userId);
  const request = await JoinRequest.findOne({ where: { id: requestId, groupId: id } });
  if (!request) return res.status(404).json({ error: 'Not found' });
  await runAtomic(async (t) => {
    await request.update({ status: REQUEST_STATUS.APPROVED }, { transaction: t });
    await GroupMember.findOrCreate({
      where: { groupId: id, userId: request.userId },
      defaults: { groupId: id, userId: request.userId, role: ROLES.MEMBER },
      transaction: t,
    });
  });
  res.json({ ok: true });
}

async function rejectRequest(req, res) {
  const { id, requestId } = req.params;
  await requireAdmin(id, req.userId);
  const request = await JoinRequest.findOne({ where: { id: requestId, groupId: id } });
  if (!request) return res.status(404).json({ error: 'Not found' });
  await request.update({ status: REQUEST_STATUS.REJECTED });
  res.json({ ok: true });
}

module.exports = {
  detail, update, remove, archive, rotateCode, transferAdmin,
  removeMember, leave, listRequests, approveRequest, rejectRequest,
};
