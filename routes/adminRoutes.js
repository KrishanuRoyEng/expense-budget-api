const router = require('express').Router();
const auth = require('../middleware/auth');
const role = require('../middleware/role');
const { getUsers } = require('../controllers/adminController');

router.get('/users', auth, role('admin'), getUsers);

module.exports = router;
