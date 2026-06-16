const mongoose = require('mongoose');
const logger = require('../shared/logger');

const connectDb = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    logger.info('MongoDB connected successfully in Movie Service');

    // Create MongoDB text index on title and description programmatically
    const db = mongoose.connection.db;
    await db.collection('movies').createIndex(
      { title: 'text', description: 'text' },
      { name: 'MovieTextIndex', language_override: 'none' }
    );
    logger.info('MongoDB: Movie text index checked/created successfully in connection setup');
  } catch (err) {
    logger.error('Failed to connect to MongoDB in Movie Service:', { error: err.message });
    throw err;
  }
};

module.exports = { connectDb };
