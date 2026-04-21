const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const JoinRequest = sequelize.define('JoinRequest', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  groupId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  status: { type: DataTypes.ENUM('pending', 'approved', 'rejected'), allowNull: false, defaultValue: 'pending' },
}, {
  tableName: 'join_requests',
  indexes: [
    { fields: ['groupId', 'status'] },
    { unique: true, fields: ['groupId', 'userId'] },
  ],
});

module.exports = JoinRequest;
