const Transaction = require('../models/Transaction');
const Category = require('../models/Category');
const findOwned = require('../utils/findOwned');
const HttpError = require('../utils/httpError');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.createTransaction = async (req, res) => {
  const category = await findOwned(Category, req.body.category_id, req.user._id, 'Category');
  if (category.type !== req.body.type) {
    throw new HttpError(400, 'Transaction type must match the category type');
  }

  const transaction = await Transaction.create({ ...req.body, user_id: req.user._id });
  return res.status(201).json({ success: true, data: transaction });
};

exports.getTransactions = async (req, res) => {
  const { page, limit, type, category, minAmount, maxAmount,
    startDate, endDate, search, sortBy, order } = req.filters;

  // Built field by field; user_id always comes from the JWT
  const filter = { user_id: req.user._id };
  if (type) filter.type = type;
  if (category) filter.category_id = category;

  if (minAmount !== undefined || maxAmount !== undefined) {
    filter.amount = {};
    if (minAmount !== undefined) filter.amount.$gte = minAmount;
    if (maxAmount !== undefined) filter.amount.$lte = maxAmount;
  }

  if (startDate || endDate) {
    filter.transactionDate = {};
    if (startDate) filter.transactionDate.$gte = startDate;
    // Dates are stored at midnight UTC, so this includes the whole end date
    if (endDate) filter.transactionDate.$lte = endDate;
  }

  if (search) filter.note = { $regex: escapeRegex(search), $options: 'i' };

  const direction = order === 'asc' ? 1 : -1;

  const [data, total] = await Promise.all([
    Transaction.find(filter)
      .sort({ [sortBy]: direction, _id: direction }) // _id keeps pages stable
      .skip((page - 1) * limit)
      .limit(limit),
    Transaction.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit);
  return res.status(200).json({
    success: true,
    data,
    pagination: {
      total,
      totalPages,
      currentPage: page,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1 && totalPages > 0,
    },
  });
};

exports.getTransaction = async (req, res) => {
  const transaction = await findOwned(Transaction, req.params.id, req.user._id, 'Transaction');
  return res.status(200).json({ success: true, data: transaction });
};
