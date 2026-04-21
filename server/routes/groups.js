const router = require('express').Router();
const { authRequired } = require('../middleware/auth');
const raw = require('../controllers/groupController');
const { wrapAll } = require('../lib/asyncHandler');

const c = wrapAll(raw);

router.use(authRequired);
router.get('/:id', c.detail);
router.put('/:id', c.update);
router.delete('/:id', c.remove);
router.post('/:id/archive', c.archive);
router.post('/:id/rotate-code', c.rotateCode);
router.post('/:id/transfer-admin', c.transferAdmin);
router.delete('/:id/members/:userId', c.removeMember);
router.post('/:id/leave', c.leave);
router.get('/:id/requests', c.listRequests);
router.post('/:id/requests/:requestId/approve', c.approveRequest);
router.post('/:id/requests/:requestId/reject', c.rejectRequest);

module.exports = router;
