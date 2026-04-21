const router = require('express').Router();
const { authRequired } = require('../middleware/auth');
const { profile, update } = require('../controllers/userController');

router.use(authRequired);
router.get('/profile', profile);
router.put('/profile', update);

module.exports = router;
