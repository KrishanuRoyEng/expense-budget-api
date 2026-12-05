const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    category_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    amount: { type: Number, required: true, min: 0.01 },
    type: { type: String, enum: ['income', 'expense'], required: true },
    note: { type: String, trim: true, maxlength: 500 },
    transactionDate: { type: Date, required: true },
  },
  { timestamps: true }
);

transactionSchema.index({ user_id: 1, transactionDate: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
