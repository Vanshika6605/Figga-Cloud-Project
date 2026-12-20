/**
 * Frozen enum arrays shared across Mongoose schemas, domain logic, and validation.
 */

/** @type {readonly string[]} */
export const SERVICE_STATUSES = Object.freeze(['UNKNOWN', 'UP', 'DEGRADED', 'DOWN']);

/** @type {readonly string[]} */
export const INCIDENT_TYPES = Object.freeze([
  'SERVICE_DOWN',
  'HIGH_LATENCY',
  'COST_BUDGET',
  'COST_ANOMALY',
]);

/** @type {readonly string[]} */
export const INCIDENT_SEVERITIES = Object.freeze(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

/** @type {readonly string[]} */
export const INCIDENT_STATUSES = Object.freeze(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']);

/** @type {readonly string[]} */
export const INCIDENT_RESOLVED_BY = Object.freeze(['USER', 'AUTO']);

/** @type {readonly string[]} */
export const AI_SUMMARY_SOURCES = Object.freeze(['LLM', 'TEMPLATE']);

/** @type {readonly string[]} */
export const CLOUD_SERVICES = Object.freeze(['EC2', 'RDS', 'S3', 'Lambda', 'CloudFront']);
