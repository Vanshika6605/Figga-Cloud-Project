import mongoose from 'mongoose';
import {
  AI_SUMMARY_SOURCES,
  INCIDENT_RESOLVED_BY,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  INCIDENT_TYPES,
} from './enums.js';

const timelineEntrySchema = new mongoose.Schema(
  {
    at: { type: Date, required: true },
    event: { type: String, required: true },
    note: { type: String, default: '' },
  },
  { _id: false }
);

/**
 * Mongoose schema for incidents with active-incident deduplication via partial unique index.
 */
const incidentSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    default: null,
  },
  type: {
    type: String,
    enum: INCIDENT_TYPES,
    required: true,
  },
  severity: {
    type: String,
    enum: INCIDENT_SEVERITIES,
    required: true,
  },
  status: {
    type: String,
    enum: INCIDENT_STATUSES,
    default: INCIDENT_STATUSES[0],
  },
  active: {
    type: Boolean,
    default: true,
  },
  dedupKey: {
    type: String,
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  details: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  openedAt: {
    type: Date,
    default: Date.now,
  },
  acknowledgedAt: {
    type: Date,
  },
  resolvedAt: {
    type: Date,
  },
  resolvedBy: {
    type: String,
    enum: [...INCIDENT_RESOLVED_BY, null],
    default: null,
  },
  timeline: {
    type: [timelineEntrySchema],
    default: [],
  },
  aiSummary: {
    text: { type: String },
    source: { type: String, enum: AI_SUMMARY_SOURCES },
    generatedAt: { type: Date },
  },
});

// Production deployments should run Model.syncIndexes() to ensure partial unique indexes match the schema.
incidentSchema.index(
  { ownerId: 1, dedupKey: 1 },
  { unique: true, partialFilterExpression: { active: true } }
);
incidentSchema.index({ ownerId: 1, status: 1, openedAt: -1 });

/**
 * Incident model representing active or resolved reliability and cost alerts.
 */
export const Incident = mongoose.model('Incident', incidentSchema);
