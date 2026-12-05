const mongoose = require('mongoose');
const HttpError = require('../utils/httpError');

const TYPES = ['income', 'expense'];
const SORT_FIELDS = ['transactionDate', 'amount', 'createdAt'];

const fail = (message) => {
  throw new HttpError(400, message);
};

const isId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

// Accepts only real calendar dates written as YYYY-MM-DD
function parseDate(value, field) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)) return date;
  }
  return fail(`${field} must be a valid date in YYYY-MM-DD format`);
}

// ---------- body field rules: each returns the clean value ----------

const text = (field, max) => (value) => {
  if (typeof value !== 'string' || !value.trim()) fail(`${field} is required`);
  if (value.trim().length > max) fail(`${field} must be at most ${max} characters`);
  return value.trim();
};

const email = (value) => {
  if (typeof value !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
    fail('A valid email is required');
  }
  return value.trim().toLowerCase();
};

const newPassword = (value) => {
  if (typeof value !== 'string' || value.length < 6) fail('Password must be at least 6 characters');
  if (Buffer.byteLength(value) > 72) fail('Password must be at most 72 bytes'); // bcrypt limit
  return value;
};

const loginPassword = (value) => {
  if (typeof value !== 'string' || !value) fail('Password is required');
  return value;
};

const type = (value) => (TYPES.includes(value) ? value : fail('Type must be income or expense'));

const categoryId = (value) => (isId(value) ? value : fail('A valid category_id is required'));

const number = (field, min) => (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) {
    fail(`${field} must be a number of at least ${min}`);
  }
  return value;
};

const integer = (field, min, max) => (value) => {
  if (!Number.isInteger(value) || value < min || value > max) {
    fail(`${field} must be a whole number from ${min} to ${max}`);
  }
  return value;
};

const note = (value) => {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') fail('Note must be text');
  if (value.length > 500) fail('Note must be at most 500 characters');
  return value;
};

// Replaces req.body with only the listed fields, so extra fields (role, user_id) are dropped
const body = (rules, { partial = false } = {}) => (req, res, next) => {
  const input = req.body;
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('A JSON body is required');

  const clean = {};
  for (const [field, rule] of Object.entries(rules)) {
    if (partial && input[field] === undefined) continue;
    const value = rule(input[field]);
    if (value !== undefined) clean[field] = value;
  }
  if (partial && Object.keys(clean).length === 0) {
    fail(`Provide at least one of: ${Object.keys(rules).join(', ')}`);
  }

  req.body = clean;
  next();
};

const idParam = (req, res, next) => {
  if (!isId(req.params.id)) fail('Invalid ID');
  next();
};

// ---------- GET /api/transactions query ----------

function transactionQuery(req, res, next) {
  const q = req.query;
  const names = ['page', 'limit', 'type', 'category', 'minAmount', 'maxAmount',
    'startDate', 'endDate', 'search', 'sortBy', 'order'];

  for (const name of names) {
    if (q[name] !== undefined && (typeof q[name] !== 'string' || q[name] === '')) {
      fail(`${name} must be a single, non-empty value`);
    }
  }

  const wholeNumber = (name, fallback, max) => {
    if (q[name] === undefined) return fallback;
    const value = Number(q[name]);
    if (!/^\d+$/.test(q[name]) || value < 1 || value > max) {
      fail(`${name} must be a whole number from 1 to ${max}`);
    }
    return value;
  };

  const amount = (name) => {
    if (q[name] === undefined) return undefined;
    if (!/^\d+(\.\d+)?$/.test(q[name]) || !Number.isFinite(Number(q[name]))) {
      fail(`${name} must be a number of 0 or more`);
    }
    return Number(q[name]);
  };

  const clean = {
    page: wholeNumber('page', 1, 1000000),
    limit: wholeNumber('limit', 10, 100),
    minAmount: amount('minAmount'),
    maxAmount: amount('maxAmount'),
    sortBy: q.sortBy ?? 'transactionDate',
    order: q.order ?? 'desc',
    search: q.search,
  };

  if (q.type !== undefined) clean.type = type(q.type);
  if (q.category !== undefined) clean.category = isId(q.category) ? q.category : fail('Invalid category ID');
  if (q.startDate !== undefined) clean.startDate = parseDate(q.startDate, 'startDate');
  if (q.endDate !== undefined) clean.endDate = parseDate(q.endDate, 'endDate');
  if (!SORT_FIELDS.includes(clean.sortBy)) fail(`sortBy must be one of: ${SORT_FIELDS.join(', ')}`);
  if (!['asc', 'desc'].includes(clean.order)) fail('order must be asc or desc');
  if (clean.search && clean.search.length > 100) fail('search must be at most 100 characters');
  if (clean.minAmount > clean.maxAmount) fail('minAmount cannot be greater than maxAmount');
  if (clean.startDate > clean.endDate) fail('startDate cannot be after endDate');

  req.filters = clean; // req.query is read-only in Express 5
  next();
}

const register = body({ name: text('Name', 100), email, password: newPassword });
const login = body({ email, password: loginPassword });

const categoryRules = { name: text('Name', 100), type };
const createCategory = body(categoryRules);
const updateCategory = body(categoryRules, { partial: true });

const createTransaction = body({
  category_id: categoryId,
  amount: number('Amount', 0.01),
  type,
  note,
  transactionDate: (value) => parseDate(value, 'transactionDate'),
});

const createBudget = body({
  category_id: categoryId,
  month: integer('Month', 1, 12),
  year: integer('Year', 2000, 2100),
  limit: number('Limit', 0),
});

module.exports = {
  register,
  login,
  createCategory,
  updateCategory,
  createTransaction,
  createBudget,
  idParam,
  transactionQuery,
};
