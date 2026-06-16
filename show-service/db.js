const mongoose = require('mongoose');
const logger = require('../shared/logger');

const connectDb = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    logger.info('MongoDB connected successfully in Show Service');
  } catch (err) {
    logger.error('Failed to connect to MongoDB in Show Service:', { error: err.message });
    throw err;
  }
};

module.exports = { connectDb };
