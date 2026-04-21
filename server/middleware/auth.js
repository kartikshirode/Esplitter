const jwt = require('jsonwebtoken');

function signAccess(user) {
  return jwt.sign(
    { sub: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_ACCESS_TTL || '15m' }
  );
}

function signRefresh(user) {
  return jwt.sign(
    { sub: user.id, kind: 'refresh' },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_REFRESH_TTL || '30d' }
  );
}

function verify(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const payload = verify(token);
    if (payload.kind === 'refresh') return res.status(401).json({ error: 'Wrong token type' });
    req.userId = payload.sub;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = { signAccess, signRefresh, verify, authRequired };
