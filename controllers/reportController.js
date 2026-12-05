const Transaction = require('../models/Transaction');

const round = (value) => Math.round(value * 100) / 100;

exports.getSummary = async (req, res) => {
  // req.user._id is already an ObjectId, which aggregate() requires
  const rows = await Transaction.aggregate([
    { $match: { user_id: req.user._id } },
    { $group: { _id: '$type', total: { $sum: '$amount' } } },
  ]);

  const totals = Object.fromEntries(rows.map((row) => [row._id, row.total]));
  const totalIncome = round(totals.income || 0);
  const totalExpense = round(totals.expense || 0);

  return res.status(200).json({
    success: true,
    data: { totalIncome, totalExpense, balance: round(totalIncome - totalExpense) },
  });
};
