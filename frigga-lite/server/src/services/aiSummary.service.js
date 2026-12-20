import { env } from '../config/env.js';

function buildDeterministicSummary({ service, latestCheck, costSpike, consecutiveFailures }) {
  const rootCauseHint = costSpike?.hasSpike
    ? 'Concurrent compute/network cost spike suggests traffic surge, retry storm, or runaway autoscaling.'
    : latestCheck.statusCode === null
      ? 'Target endpoint timed out or refused connection; verify DNS, TLS, and upstream process health.'
      : `Endpoint returned HTTP ${latestCheck.statusCode} instead of ${service.expectedStatus}; inspect application logs and recent deploys.`;

  const aiSummary = [
    `Service "${service.name}" (${service.environment}, ${service.region}) entered an incident state after ${consecutiveFailures} consecutive failed checks.`,
    `Latest probe: ${latestCheck.reason} (latency ${latestCheck.latencyMs}ms).`,
    costSpike?.hasSpike
      ? `Cost correlation: Detected an anomalous spend spike ($${costSpike.spikeLog.totalUsd}/interval, z=${costSpike.spikeLog.zScore}).`
      : 'Cost correlation: No abnormal spend spike detected in the last hour.',
    `Recommended action: ${rootCauseHint}`,
  ].join(' ');

  return { rootCauseHint, aiSummary };
}

export async function generateIncidentSummary(context) {
  const fallback = buildDeterministicSummary(context);

  if (!env.geminiApiKey) {
    return fallback;
  }

  try {
    const prompt = [
      'Summarize this cloud service incident in 2 concise sentences and provide a 1-sentence root cause hint.',
      `Service: ${context.service.name} (${context.service.environment}, ${context.service.region})`,
      `Latest Check: ${context.latestCheck.reason}, latency=${context.latestCheck.latencyMs}ms`,
      `Consecutive Failures: ${context.consecutiveFailures}`,
      `Cost Spike Correlated: ${context.costSpike?.hasSpike ? 'yes' : 'no'}`,
    ].join('\n');

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${env.geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );

    if (!res.ok) return fallback;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return fallback;

    return {
      rootCauseHint: fallback.rootCauseHint,
      aiSummary: text,
    };
  } catch {
    return fallback;
  }
}
