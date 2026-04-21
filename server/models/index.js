const { sequelize } = require('../config/database');
const User = require('./User');
const Group = require('./Group');
const GroupMember = require('./GroupMember');
const Transaction = require('./Transaction');
const JoinRequest = require('./JoinRequest');

Group.belongsTo(User, { as: 'admin', foreignKey: 'adminId' });
Group.hasMany(GroupMember, { foreignKey: 'groupId' });
Group.hasMany(Transaction, { foreignKey: 'groupId' });
Group.hasMany(JoinRequest, { foreignKey: 'groupId' });

GroupMember.belongsTo(Group, { foreignKey: 'groupId' });
GroupMember.belongsTo(User, { foreignKey: 'userId' });

Transaction.belongsTo(Group, { foreignKey: 'groupId' });
Transaction.belongsTo(User, { as: 'payer', foreignKey: 'payerId' });
Transaction.belongsTo(User, { as: 'payee', foreignKey: 'payeeId' });

JoinRequest.belongsTo(Group, { foreignKey: 'groupId' });
JoinRequest.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(GroupMember, { foreignKey: 'userId' });

module.exports = { sequelize, User, Group, GroupMember, Transaction, JoinRequest };
