const { User } = require('../models');

async function profile(req, res) {
  const user = await User.findByPk(req.userId, { attributes: ['id', 'name', 'email', 'upiId'] });
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
}

async function update(req, res) {
  const user = await User.findByPk(req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { name, upiId } = req.body || {};
  await user.update({
    name: name ? String(name).trim() : user.name,
    upiId: upiId !== undefined ? upiId : user.upiId,
  });
  res.json({ user: { id: user.id, name: user.name, email: user.email, upiId: user.upiId } });
}

module.exports = { profile, update };
