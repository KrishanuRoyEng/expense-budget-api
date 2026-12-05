const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const HttpError = require('../utils/httpError');

const publicUser = ({ _id, name, email, role }) => ({ _id, name, email, role });

exports.register = async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.exists({ email })) throw new HttpError(409, 'Email is already registered');

  const user = await User.create({ name, email, password: await bcrypt.hash(password, 10) });
  return res.status(201).json({ success: true, data: publicUser(user) });
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '1d' });
  return res.status(200).json({ success: true, token, data: publicUser(user) });
};
