const { randomBytes } = require('crypto');
const { GroupMember } = require('../models');
const { ROLES } = require('./constants');

function generateInviteCode(len = 8) {
  return randomBytes(len).toString('base64url').slice(0, len).toUpperCase();
}

async function getMembership(groupId, userId, options = {}) {
  return GroupMember.findOne({ where: { groupId, userId }, ...options });
}

async function requireAdmin(groupId, userId) {
  const m = await getMembership(groupId, userId);
  if (!m || m.role !== ROLES.ADMIN) {
    const err = new Error('Admin role required');
    err.status = 403;
    throw err;
  }
  return m;
}

async function requireMember(groupId, userId) {
  const m = await getMembership(groupId, userId);
  if (!m) {
    const err = new Error('Not a member of this group');
    err.status = 403;
    throw err;
  }
  return m;
}

module.exports = { generateInviteCode, getMembership, requireAdmin, requireMember };
