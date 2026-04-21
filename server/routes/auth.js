const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { register, login, refresh, logout } = require('../controllers/authController');
const { validateRegister, validateLogin } = require('../middleware/validation');
const { wrap } = require('../lib/asyncHandler');

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true });

router.post('/register', authLimiter, validateRegister, wrap(register));
router.post('/login', authLimiter, validateLogin, wrap(login));
router.post('/refresh', wrap(refresh));
router.post('/logout', wrap(logout));

module.exports = router;
