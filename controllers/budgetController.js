const Budget = require('../models/Budget');
const Category = require('../models/Category');
const findOwned = require('../utils/findOwned');
const HttpError = require('../utils/httpError');

exports.createBudget = async (req, res) => {
  const { category_id, month, year } = req.body;

  const category = await findOwned(Category, category_id, req.user._id, 'Category');
  if (category.type !== 'expense') {
    throw new HttpError(400, 'Budgets are allowed only for expense categories');
  }
  if (await Budget.exists({ user_id: req.user._id, category_id, month, year })) {
    throw new HttpError(409, 'A budget already exists for this category and month');
  }

  const budget = await Budget.create({ ...req.body, user_id: req.user._id });
  return res.status(201).json({ success: true, data: budget });
};

exports.getBudgets = async (req, res) => {
  const budgets = await Budget.find({ user_id: req.user._id }).sort({ year: -1, month: -1 });
  return res.status(200).json({ success: true, data: budgets });
};
