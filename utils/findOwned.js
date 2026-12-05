const HttpError = require('./httpError');

// Returns the record only if it belongs to the user: 404 if missing, 403 if someone else's
async function findOwned(Model, id, userId, label) {
  const record = await Model.findById(id);
  if (!record) throw new HttpError(404, `${label} not found`);
  if (!record.user_id.equals(userId)) {
    throw new HttpError(403, `You do not have access to this ${label.toLowerCase()}`);
  }
  return record;
}

module.exports = findOwned;
