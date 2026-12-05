const router = require('express').Router();
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const controller = require('../controllers/transactionController');

router.use(auth);

router.post('/', validate.createTransaction, controller.createTransaction);
router.get('/', validate.transactionQuery, controller.getTransactions);
router.get('/:id', validate.idParam, controller.getTransaction);

module.exports = router;
