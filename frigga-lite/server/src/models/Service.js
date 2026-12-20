import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    url: { type: String, required: true, trim: true },
    method: { type: String, enum: ['GET', 'HEAD', 'POST'], default: 'GET' },
    expectedStatus: { type: Number, default: 200 },
    latencyThresholdMs: { type: Number, default: 800, min: 50, max: 30000 },
    environment: { type: String, enum: ['prod', 'staging', 'dev'], default: 'prod' },
    region: { type: String, default: 'us-east-1', trim: true },
    status: { type: String, enum: ['healthy', 'degraded', 'down', 'unknown'], default: 'unknown' },
    lastCheckedAt: { type: Date, default: null },
    lastLatencyMs: { type: Number, default: null },
    monthlyBudgetUsd: { type: Number, default: 150, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

serviceSchema.index({ ownerId: 1, name: 1 }, { unique: true });

export const Service = mongoose.model('Service', serviceSchema);
