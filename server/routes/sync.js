const router = require('express').Router();
const { authRequired } = require('../middleware/auth');
const { sync, createOrJoinGroup, listGroups } = require('../controllers/syncController');

router.use(authRequired);
router.post('/', sync);
router.post('/groups', createOrJoinGroup);
router.get('/groups', listGroups);

module.exports = router;
