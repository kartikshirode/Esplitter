function isEmail(s) {
  return typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

function isNonEmptyString(s, max = 255) {
  return typeof s === 'string' && s.trim().length > 0 && s.length <= max;
}

function isPositiveNumber(n) {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

function badRequest(res, message) {
  return res.status(400).json({ error: message });
}

function validateRegister(req, res, next) {
  const { name, email, password } = req.body || {};
  if (!isNonEmptyString(name, 100)) return badRequest(res, 'name required');
  if (!isEmail(email)) return badRequest(res, 'valid email required');
  if (!isNonEmptyString(password) || password.length < 8)
    return badRequest(res, 'password must be at least 8 chars');
  next();
}

function validateLogin(req, res, next) {
  const { email, password } = req.body || {};
  if (!isEmail(email) || !isNonEmptyString(password)) return badRequest(res, 'email & password required');
  next();
}

function validateExpense(req, res, next) {
  const { groupId, amount, description, splits, splitMode } = req.body || {};
  if (!isNonEmptyString(groupId)) return badRequest(res, 'groupId required');
  if (!isPositiveNumber(amount)) return badRequest(res, 'amount must be > 0');
  if (!isNonEmptyString(description, 500)) return badRequest(res, 'description required');
  if (splitMode && !['equal', 'custom', 'percentage'].includes(splitMode))
    return badRequest(res, 'invalid splitMode');
  const { validateSplits } = require('../lib/splits');
  const err = validateSplits(splits, amount);
  if (err) return badRequest(res, err);
  next();
}

module.exports = { validateRegister, validateLogin, validateExpense, isEmail, isNonEmptyString, isPositiveNumber };
