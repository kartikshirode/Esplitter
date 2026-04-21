const router = require('express').Router();
const { authRequired } = require('../middleware/auth');
const { sync, createOrJoinGroup, listGroups } = require('../controllers/syncController');
const { wrap } = require('../lib/asyncHandler');

router.use(authRequired);
router.post('/', wrap(sync));
router.post('/groups', wrap(createOrJoinGroup));
router.get('/groups', wrap(listGroups));

module.exports = router;
