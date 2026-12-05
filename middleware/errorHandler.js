const HttpError = require('../utils/httpError');

function notFound(req, res) {
  return res.status(404).json({ success: false, message: 'Route not found' });
}

function errorHandler(err, req, res, next) {
  let status = 500;
  let message = 'Something went wrong';

  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
  } else if (err.name === 'ValidationError' || err.name === 'CastError') {
    status = 400;
    message = 'Invalid data';
  } else if (err.code === 11000) {
    status = 409;
    message = 'Record already exists';
  } else if (err.status >= 400 && err.status < 500) {
    status = err.status;
    message = 'Invalid request';
  } else {
    console.error(err);
  }

  return res.status(status).json({ success: false, message });
}

module.exports = { notFound, errorHandler };
