const Category = require('../models/Category');
const Transaction = require('../models/Transaction');
const Budget = require('../models/Budget');
const findOwned = require('../utils/findOwned');
const HttpError = require('../utils/httpError');

const isInUse = async (categoryId) =>
  Boolean(
    (await Transaction.exists({ category_id: categoryId })) ||
      (await Budget.exists({ category_id: categoryId }))
  );

exports.createCategory = async (req, res) => {
  const category = await Category.create({ ...req.body, user_id: req.user._id });
  return res.status(201).json({ success: true, data: category });
};

exports.getCategories = async (req, res) => {
  const categories = await Category.find({ user_id: req.user._id }).sort({ name: 1 });
  return res.status(200).json({ success: true, data: categories });
};

exports.updateCategory = async (req, res) => {
  const category = await findOwned(Category, req.params.id, req.user._id, 'Category');

  if (req.body.type && req.body.type !== category.type && (await isInUse(category._id))) {
    throw new HttpError(409, 'Cannot change the type of a category that is in use');
  }

  category.set(req.body);
  await category.save();
  return res.status(200).json({ success: true, data: category });
};

exports.deleteCategory = async (req, res) => {
  const category = await findOwned(Category, req.params.id, req.user._id, 'Category');

  if (await isInUse(category._id)) {
    throw new HttpError(409, 'Cannot delete a category that is in use');
  }

  await category.deleteOne();
  return res.status(200).json({ success: true, message: 'Category deleted' });
};
