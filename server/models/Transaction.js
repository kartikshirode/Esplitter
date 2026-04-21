const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Transaction = sequelize.define('Transaction', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  clientId: { type: DataTypes.STRING(80), allowNull: false },
  groupId: { type: DataTypes.UUID, allowNull: false },
  type: { type: DataTypes.ENUM('expense', 'payment'), allowNull: false, defaultValue: 'expense' },
  payerId: { type: DataTypes.UUID, allowNull: false },
  payeeId: { type: DataTypes.UUID, allowNull: true },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  description: { type: DataTypes.STRING(500), allowNull: false, defaultValue: '' },
  splitMode: { type: DataTypes.ENUM('equal', 'custom', 'percentage'), allowNull: false, defaultValue: 'equal' },
  splits: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
  status: { type: DataTypes.ENUM('pending', 'paid', 'confirmed'), allowNull: false, defaultValue: 'pending' },
  occurredAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  deletedAt: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'transactions',
  indexes: [
    { fields: ['groupId', 'updatedAt'] },
    { unique: true, fields: ['clientId', 'payerId'] },
    { fields: ['payerId'] },
  ],
});

module.exports = Transaction;
