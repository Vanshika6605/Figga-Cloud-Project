import mongoose from 'mongoose';

const costLogSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    computeUsd: { type: Number, required: true, min: 0 },
    networkUsd: { type: Number, required: true, min: 0 },
    storageUsd: { type: Number, required: true, min: 0 },
    totalUsd: { type: Number, required: true, min: 0 },
    isAnomaly: { type: Boolean, default: false },
    zScore: { type: Number, default: 0 },
    recordedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

costLogSchema.index({ serviceId: 1, recordedAt: -1 });

export const CostLog = mongoose.model('CostLog', costLogSchema);
