const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['income', 'expense'], required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Category', categorySchema);
