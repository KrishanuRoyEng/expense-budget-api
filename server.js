require('dotenv').config();

const app = require('./app');
const connectDB = require('./config/db');

const PORT = process.env.PORT || 5000;

async function start() {
  for (const name of ['MONGO_URI', 'JWT_SECRET']) {
    if (!process.env[name]) throw new Error(`Missing environment variable: ${name}`);
  }
  await connectDB(process.env.MONGO_URI);
  app.listen(PORT, (error) => {
    if (error) throw error;
    console.log(`Server running on port ${PORT}`);
  });
}

start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
