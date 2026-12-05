const HttpError = require('../utils/httpError');

const role = (...allowed) => (req, res, next) => {
  if (!allowed.includes(req.user.role)) throw new HttpError(403, 'Insufficient permission');
  next();
};

module.exports = role;
