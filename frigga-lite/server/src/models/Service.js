import mongoose from 'mongoose';
import { SERVICE_STATUSES } from './enums.js';

/**
 * Mongoose schema for monitored HTTP services and their latest check state.
 */
const serviceSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    url: {
      type: String,
      required: true,
    },
    expectedStatus: {
      type: Number,
      default: 200,
    },
    latencyThresholdMs: {
      type: Number,
      default: 800,
      min: 50,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    simulateOutage: {
      type: Boolean,
      default: false,
    },
    currentStatus: {
      type: String,
      enum: SERVICE_STATUSES,
      default: SERVICE_STATUSES[0],
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
      min: 0,
    },
    consecutiveSuccesses: {
      type: Number,
      default: 0,
      min: 0,
    },
    consecutiveSlow: {
      type: Number,
      default: 0,
      min: 0,
    },
    consecutiveFast: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastCheckedAt: {
      type: Date,
    },
    lastLatencyMs: {
      type: Number,
    },
    lastStatusCode: {
      type: Number,
    },
  },
  {
    timestamps: true,
  }
);

serviceSchema.index({ owner: 1, name: 1 }, { unique: true });

/**
 * Service model representing a monitored endpoint owned by a user.
 */
export const Service = mongoose.model('Service', serviceSchema);
