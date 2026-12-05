const mongoose = require('mongoose');

async function connectDB(uri) {
  await mongoose.connect(uri);
  // Make sure unique indexes exist before requests are accepted
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  console.log('MongoDB connected');
}

module.exports = connectDB;
