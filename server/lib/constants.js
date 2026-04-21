module.exports = {
  ROLES: { ADMIN: 'admin', MEMBER: 'member' },
  TX_TYPES: { EXPENSE: 'expense', PAYMENT: 'payment' },
  TX_STATUS: { PENDING: 'pending', PAID: 'paid', CONFIRMED: 'confirmed' },
  SPLIT_MODES: { EQUAL: 'equal', CUSTOM: 'custom', PERCENTAGE: 'percentage' },
  REQUEST_STATUS: { PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected' },
  SYNC_LIMIT_DEFAULT: 100,
  SYNC_LIMIT_MAX: 1000,
};
