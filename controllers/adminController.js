const User = require('../models/User');

exports.getUsers = async (req, res) => {
  const users = await User.find().select('name email role createdAt');
  return res.status(200).json({ success: true, data: users });
};
