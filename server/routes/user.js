const router = require('express').Router();
const { authRequired } = require('../middleware/auth');
const { profile, update } = require('../controllers/userController');
const { wrap } = require('../lib/asyncHandler');

router.use(authRequired);
router.get('/profile', wrap(profile));
router.put('/profile', wrap(update));

module.exports = router;
