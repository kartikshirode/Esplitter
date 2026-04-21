const router = require('express').Router();
const { authRequired } = require('../middleware/auth');
const { validateExpense } = require('../middleware/validation');
const raw = require('../controllers/expenseController');
const { wrapAll } = require('../lib/asyncHandler');

const c = wrapAll(raw);

router.use(authRequired);
router.get('/:groupId/balances', c.balances);
router.get('/:groupId/:id', c.detail);
router.get('/:groupId', c.list);
router.post('/', validateExpense, c.create);
router.put('/:id', c.update);
router.delete('/:id', c.remove);

module.exports = router;
