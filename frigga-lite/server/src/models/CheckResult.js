import mongoose from 'mongoose';

const checkResultSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    ok: { type: Boolean, required: true },
    state: { type: String, enum: ['healthy', 'degraded', 'down'], required: true },
    statusCode: { type: Number, default: null },
    latencyMs: { type: Number, required: true, min: 0 },
    reason: { type: String, default: 'OK' },
    checkedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

checkResultSchema.index({ serviceId: 1, checkedAt: -1 });

export const CheckResult = mongoose.model('CheckResult', checkResultSchema);
