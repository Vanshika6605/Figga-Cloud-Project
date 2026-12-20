import mongoose from 'mongoose';

/**
 * Mongoose schema for individual health-check probe results with a 7-day TTL.
 */
const checkResultSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    ts: {
      type: Date,
      required: true,
      default: Date.now,
    },
    ok: {
      type: Boolean,
      required: true,
    },
    statusCode: {
      type: Number,
      default: null,
    },
    latencyMs: {
      type: Number,
      default: null,
    },
    error: {
      type: String,
      default: null,
      maxlength: 200,
    },
  },
  {
    timestamps: false,
  }
);

checkResultSchema.index({ serviceId: 1, ts: -1 });
checkResultSchema.index({ ts: 1 }, { expireAfterSeconds: 604800 });

/**
 * CheckResult model storing time-series probe outcomes.
 */
export const CheckResult = mongoose.model('CheckResult', checkResultSchema);
