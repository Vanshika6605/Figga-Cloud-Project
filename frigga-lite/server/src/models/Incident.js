import mongoose from 'mongoose';

const incidentSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    status: { type: String, enum: ['open', 'acknowledged', 'resolved'], default: 'open', index: true },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'high' },
    rootCauseHint: { type: String, default: '' },
    aiSummary: { type: String, default: '' },
    correlatedCostSpike: { type: Boolean, default: false },
    openedAt: { type: Date, default: Date.now },
    acknowledgedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

incidentSchema.index({ ownerId: 1, status: 1, openedAt: -1 });

export const Incident = mongoose.model('Incident', incidentSchema);
