import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

/**
 * Connects Mongoose to MongoDB using the provided URI or env.MONGODB_URI.
 * @param {string} [uri] - MongoDB connection string.
 * @returns {Promise<typeof mongoose>}
 */
export async function connect(uri = env.MONGODB_URI) {
  try {
    mongoose.set('strictQuery', true);
    const conn = await mongoose.connect(uri);
    logger.info('Connected to MongoDB', {
      host: conn.connection.host,
      db: conn.connection.name,
    });
    return conn;
  } catch (err) {
    logger.error('MongoDB connection failed', { error: err.message });
    throw err;
  }
}

/**
 * Closes the active Mongoose connection.
 * @returns {Promise<void>}
 */
export async function disconnect() {
  await mongoose.disconnect();
  logger.info('Disconnected from MongoDB');
}
