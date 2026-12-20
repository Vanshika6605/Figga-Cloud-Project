import mongoose from 'mongoose';
import { CLOUD_SERVICES } from './enums.js';

/**
 * Truncates a Date to the start of its UTC hour.
 * @param {Date|string|number} value - Input date value.
 * @returns {Date}
 */
function truncateToUtcHour(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  date.setUTCMinutes(0, 0, 0);
  return date;
}

/**
 * Mongoose schema for hourly simulated cloud cost buckets stored in integer cents.
 */
const costLogSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  serviceName: {
    type: String,
    enum: CLOUD_SERVICES,
    required: true,
  },
  bucket: {
    type: Date,
    required: true,
    set: truncateToUtcHour,
  },
  amountCents: {
    type: Number,
    required: true,
    min: 0,
    validate: {
      validator: Number.isInteger,
      message: 'amountCents must be an integer',
    },
  },
});

costLogSchema.index({ ownerId: 1, serviceName: 1, bucket: 1 }, { unique: true });

/**
 * CostLog model storing hourly spend per cloud service in integer cents.
 */
export const CostLog = mongoose.model('CostLog', costLogSchema);

