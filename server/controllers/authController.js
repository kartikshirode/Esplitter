const bcrypt = require('bcryptjs');
const { User } = require('../models');
const { signAccess, signRefresh, verify } = require('../middleware/auth');

function refreshCookieOpts() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  };
}

async function register(req, res) {
  const { name, email, password, upiId } = req.body;
  const existing = await User.findOne({ where: { email: email.toLowerCase() } });
  if (existing) return res.status(409).json({ error: 'Email already registered' });

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name: name.trim(),
    email: email.toLowerCase(),
    passwordHash,
    upiId: upiId || null,
  });

  const accessToken = signAccess(user);
  const refreshToken = signRefresh(user);
  res.cookie('refreshToken', refreshToken, refreshCookieOpts());
  res.status(201).json({
    accessToken,
    user: { id: user.id, name: user.name, email: user.email, upiId: user.upiId },
  });
}

async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ where: { email: email.toLowerCase() } });
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  const accessToken = signAccess(user);
  const refreshToken = signRefresh(user);
  res.cookie('refreshToken', refreshToken, refreshCookieOpts());
  res.json({
    accessToken,
    user: { id: user.id, name: user.name, email: user.email, upiId: user.upiId },
  });
}

async function refresh(req, res) {
  const token = req.cookies?.refreshToken;
  if (!token) return res.status(401).json({ error: 'No refresh token' });
  try {
    const payload = verify(token);
    if (payload.kind !== 'refresh') return res.status(401).json({ error: 'Wrong token type' });
    const user = await User.findByPk(payload.sub);
    if (!user) return res.status(401).json({ error: 'User not found' });
    const accessToken = signAccess(user);
    res.json({ accessToken });
  } catch {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }
}

async function logout(_req, res) {
  res.clearCookie('refreshToken', { path: '/api/auth' });
  res.json({ ok: true });
}

module.exports = { register, login, refresh, logout };
