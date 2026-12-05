const router = require('express').Router();
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const controller = require('../controllers/categoryController');

router.use(auth);

router.post('/', validate.createCategory, controller.createCategory);
router.get('/', controller.getCategories);
router.put('/:id', validate.idParam, validate.updateCategory, controller.updateCategory);
router.delete('/:id', validate.idParam, controller.deleteCategory);

module.exports = router;
