const router = require('express').Router();
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const controller = require('../controllers/budgetController');

router.use(auth);

router.post('/', validate.createBudget, controller.createBudget);
router.get('/', controller.getBudgets);

module.exports = router;
