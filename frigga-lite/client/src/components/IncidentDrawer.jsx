import { CheckCircle2, Sparkles, X } from 'lucide-react';
import { SEVERITY_STYLES, formatRelativeTime } from '../utils/format.js';

export function IncidentDrawer({ incident, onClose, onTransition, isUpdating }) {
  if (!incident) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col justify-between border-l border-slate-800 bg-slate-950 p-6 shadow-2xl">
        <div className="overflow-y-auto">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span
                className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${
                  SEVERITY_STYLES[incident.severity] || SEVERITY_STYLES.medium
                }`}
              >
                {incident.severity} · {incident.status}
              </span>
              <h2 className="mt-2 text-lg font-semibold text-slate-100">{incident.title}</h2>
              <p className="mt-1 text-xs text-slate-400">
                Opened {formatRelativeTime(incident.openedAt)} ·{' '}
                {incident.serviceId?.name || 'Unknown service'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-6 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-400">
                <Sparkles className="h-4 w-4" />
                AI Incident Summary
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">
                {incident.aiSummary || incident.description}
              </p>
            </div>

            {incident.rootCauseHint && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Root Cause Hint
                </div>
                <p className="mt-1.5 text-sm text-slate-300">{incident.rootCauseHint}</p>
              </div>
            )}

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-400">
              <div>
                Cost Spike Correlated:{' '}
                <span className="font-medium text-slate-200">
                  {incident.correlatedCostSpike ? 'Yes (anomalous spend detected)' : 'No'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3 border-t border-slate-800 pt-4">
          {incident.status === 'open' && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onTransition(incident._id, 'acknowledged')}
              className="flex-1 rounded-lg bg-amber-500/20 px-4 py-2 text-sm font-medium text-amber-300 hover:bg-amber-500/30 disabled:opacity-50"
            >
              Acknowledge
            </button>
          )}
          {incident.status !== 'resolved' && (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onTransition(incident._id, 'resolved')}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Resolve Incident
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
