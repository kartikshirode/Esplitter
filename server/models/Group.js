const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Group = sequelize.define('Group', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  name: { type: DataTypes.STRING(120), allowNull: false },
  inviteCode: { type: DataTypes.STRING(16), allowNull: false, unique: true },
  adminId: { type: DataTypes.UUID, allowNull: false },
  archivedAt: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'groups',
  indexes: [{ unique: true, fields: ['inviteCode'] }],
});

module.exports = Group;
