import axios from 'axios';
import { env } from '../config/env.js';
import { CheckResult } from '../models/CheckResult.js';
import { AI_SUMMARY_SOURCES } from '../models/enums.js';
import { Incident } from '../models/Incident.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { getRelatedSignals } from './correlation.js';

const SYSTEM_PROMPT =
  'You are an SRE assistant. Given incident evidence as JSON, write exactly two sentences: the most likely root cause, then one concrete next step. Use only facts in the evidence. If the evidence is not enough, say what is missing. No markdown.';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = 'llama-3.1-8b-instant';
const DEFAULT_GEMINI_MODEL = 'gemini-2.0-flash';
const LLM_TIMEOUT_MS = 8000;

/**
 * Strips ASCII control characters and truncates a string to maxLen characters.
 * @param {unknown} value
 * @param {number} [maxLen=200]
 * @returns {string}
 */
function sanitizeString(value, maxLen = 200) {
  const raw = String(value ?? '');
  let cleaned = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      cleaned += raw[i];
    }
  }
  return cleaned.trim().slice(0, maxLen);
}

/**
 * Pure function that builds a compact, prompt-injection-safe evidence object.
 * Never includes HTTP response bodies.
 * @param {Record<string, unknown>} incident
 * @param {Array<Record<string, unknown>>} [lastChecks=[]]
 * @param {Array<{ text: string }>} [signals=[]]
 * @returns {Record<string, unknown>}
 */
export function buildEvidence(incident, lastChecks = [], signals = []) {
  const serviceName = incident?.serviceId?.name || 'Platform';

  return {
    service: sanitizeString(serviceName),
    type: incident.type,
    severity: incident.severity,
    openedAt: incident.openedAt,
    lastChecks: lastChecks.slice(0, 5).map((chk) => ({
      ts: chk.ts,
      statusCode: chk.statusCode ?? null,
      latencyMs: chk.latencyMs ?? null,
      error: chk.error ? sanitizeString(chk.error) : null,
    })),
    signals: signals.slice(0, 5).map((sig) => sanitizeString(sig.text)),
  };
}

/**
 * Calls the configured LLM provider (Groq OpenAI-compatible API, with a Gemini branch).
 * @param {Array<{ role: 'system'|'user', content: string }>} messages
 * @param {{ httpPost?: Function }} [options]
 * @returns {Promise<string>}
 */
export async function callLlm(
  messages,
  {
    httpPost = axios.post,
    provider = env.LLM_PROVIDER || 'groq',
    apiKey = env.LLM_API_KEY,
    model = env.LLM_MODEL,
  } = {}
) {
  if (!apiKey) {
    throw new Error('LLM_API_KEY is not configured');
  }

  if (provider.toLowerCase() === 'gemini') {
    const geminiModel = model || DEFAULT_GEMINI_MODEL;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${apiKey}`;
    const combinedPrompt = messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n');
    const res = await httpPost(
      url,
      {
        contents: [{ parts: [{ text: combinedPrompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 150 },
      },
      { timeout: LLM_TIMEOUT_MS, headers: { 'Content-Type': 'application/json' } }
    );
    return res?.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }

  const groqModel = model || DEFAULT_GROQ_MODEL;
  const res = await httpPost(
    GROQ_ENDPOINT,
    {
      model: groqModel,
      messages,
      temperature: 0.2,
      max_tokens: 150,
    },
    {
      timeout: LLM_TIMEOUT_MS,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    }
  );

  return res?.data?.choices?.[0]?.message?.content || '';
}

/**
 * Collapses whitespace, keeps at most the first two sentences, and caps at 300 characters.
 * @param {string} text
 * @returns {string}
 */
export function postProcess(text) {
  const collapsed = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!collapsed) return '';

  const sentences = collapsed.match(/[^.!?]+[.!?]+/g);
  const twoSentences = sentences
    ? sentences
        .slice(0, 2)
        .map((s) => s.trim())
        .join(' ')
    : collapsed;
  return twoSentences.slice(0, 300).trim();
}

/**
 * Deterministic fallback summary per incident type when LLM is unavailable or fails.
 * @param {Record<string, unknown>} incident
 * @param {Record<string, unknown>} evidence
 * @returns {string}
 */
export function templateSummary(incident, evidence) {
  const service = evidence?.service || 'Service';
  const details = incident?.details || {};

  if (incident.type === 'SERVICE_DOWN') {
    const failures = details.failures ?? evidence?.lastChecks?.length ?? 2;
    const lastErr = evidence?.lastChecks?.[0]?.error || 'endpoint unreachable';
    return `${service} failed ${failures} consecutive checks, last error: ${lastErr}. Check recent deploys and the host's health.`;
  }

  if (incident.type === 'HIGH_LATENCY') {
    const latency = details.latencyMs ?? evidence?.lastChecks?.[0]?.latencyMs ?? 'high';
    const threshold = details.threshold ?? 800;
    return `${service} exceeded latency threshold (${latency} ms vs ${threshold} ms). Inspect downstream dependencies and database query performance.`;
  }

  if (incident.type === 'COST_BUDGET') {
    const total = details.totalCents ?? 0;
    const budget = details.budgetCents ?? 12000;
    return `Daily cloud spend reached ${total} cents against a ${budget} cents budget. Review top-spending services and recent traffic spikes.`;
  }

  if (incident.type === 'COST_ANOMALY') {
    const cloudSvc = details.serviceName || 'Cloud service';
    const ratio = details.ratio ?? 'elevated';
    return `${cloudSvc} hourly spend reached ${ratio}x its historical mean. Inspect autoscaling rules, retry loops, and unexpected workloads.`;
  }

  return `${service} triggered a ${incident.type} alert. Review recent checks and correlated signals.`;
}

/**
 * Generates and persists an AI or template summary on an owned incident.
 * @param {string} incidentId
 * @param {unknown} ownerId
 * @param {{ llmCall?: Function, now?: Date }} [options]
 * @returns {Promise<{ text: string, source: 'LLM'|'TEMPLATE', generatedAt: Date }>}
 */
export async function generateSummary(incidentId, ownerId, { llmCall = callLlm, now = new Date() } = {}) {
  const incident = await Incident.findOne({ _id: incidentId, ownerId }).populate(
    'serviceId',
    'name url currentStatus'
  );
  if (!incident) {
    throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
  }

  const [lastChecks, signals] = await Promise.all([
    incident.serviceId
      ? CheckResult.find({ serviceId: incident.serviceId._id }).sort({ ts: -1 }).limit(5).lean()
      : [],
    getRelatedSignals(incident),
  ]);

  const evidence = buildEvidence(incident, lastChecks, signals);
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: JSON.stringify(evidence) },
  ];

  let text = '';
  let source = AI_SUMMARY_SOURCES[1]; // TEMPLATE

  try {
    const raw = await llmCall(messages);
    const processed = postProcess(raw);
    if (processed) {
      text = processed;
      source = AI_SUMMARY_SOURCES[0]; // LLM
    }
  } catch (err) {
    logger.warn('LLM summary failed, falling back to template', {
      incidentId: String(incident._id),
      reason: err.message,
    });
  }

  if (!text) {
    text = postProcess(templateSummary(incident, evidence));
    source = AI_SUMMARY_SOURCES[1];
  }

  const aiSummary = { text, source, generatedAt: now };

  await Incident.updateOne(
    { _id: incident._id, ownerId },
    {
      $set: { aiSummary },
      $push: {
        timeline: {
          at: now,
          event: 'SUMMARY_GENERATED',
          note: `Summary generated (${source})`,
        },
      },
    }
  );

  return aiSummary;
}
