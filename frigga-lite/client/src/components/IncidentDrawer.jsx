import { useEffect, useRef } from 'react';
import { Activity, AlertTriangle, DollarSign, Sparkles, X } from 'lucide-react';
import { useGenerateSummary, useIncident } from '../api/hooks.js';
import { formatRelativeTime } from '../lib/format.js';
import { Skeleton } from './Skeleton.jsx';

const SEVERITY_CLASSES = {
  CRITICAL: 'border-status-down/40 bg-status-down/15 text-status-down',
  HIGH: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  MEDIUM: 'border-status-degraded/40 bg-status-degraded/15 text-status-degraded',
  LOW: 'border-status-neutral/40 bg-status-neutral/15 text-slate-300',
};

const STATUS_CLASSES = {
  OPEN: 'border-status-down/40 bg-status-down/15 text-status-down',
  ACKNOWLEDGED: 'border-status-degraded/40 bg-status-degraded/15 text-status-degraded',
  RESOLVED: 'border-status-up/40 bg-status-up/15 text-status-up',
};

const SIGNAL_META = {
  INCIDENT: { label: 'Incident', Icon: AlertTriangle, color: 'text-status-down' },
  COST: { label: 'Cost', Icon: DollarSign, color: 'text-status-degraded' },
  LATENCY: { label: 'Latency', Icon: Activity, color: 'text-sky-400' },
};

function formatDuration(openedAt, resolvedAt) {
  if (!openedAt) return '—';
  const start = new Date(openedAt).getTime();
  const end = resolvedAt ? new Date(resolvedAt).getTime() : Date.now();
  const mins = Math.max(0, Math.round((end - start) / 60000));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}

function formatOffset(offsetMinutes) {
  const n = Number(offsetMinutes) || 0;
  if (n < 0) return `${Math.abs(n)} min before`;
  if (n > 0) return `${n} min after`;
  return '0 min';
}

export function IncidentDrawer({ incidentId, onClose, onAcknowledge, onResolve, pendingId }) {
  const { data, isLoading, isError, error, refetch } = useIncident(incidentId);
  const generateSummary = useGenerateSummary();
  const drawerRef = useRef(null);
  const closeBtnRef = useRef(null);

  const incident = data?.incident;
  const signals = [...(data?.signals || [])].sort(
    (a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime()
  );

  useEffect(() => {
    if (!incidentId) return undefined;
    generateSummary.reset();
    setTimeout(() => closeBtnRef.current?.focus(), 0);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [incidentId, onClose]);

  if (!incidentId) return null;

  const detailEntries =
    incident?.details && typeof incident.details === 'object'
      ? Object.entries(incident.details)
      : [];

  const summaryErrorMsg =
    generateSummary.error?.code === 'RATE_LIMITED'
      ? 'Try again in a minute'
      : generateSummary.error?.message;

  return (
    <div className="fixed inset-0 z-50">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-xs"
      />

      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="incident-drawer-title"
        className="fixed inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-2xl border-t border-slate-800 bg-slate-950 shadow-2xl sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-full sm:max-w-lg sm:rounded-none sm:border-t-0 sm:border-l"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="min-w-0">
            <h2 id="incident-drawer-title" className="text-base font-semibold text-slate-100">
              {incident ? incident.title : 'Incident Details'}
            </h2>
            {incident && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    SEVERITY_CLASSES[incident.severity] || SEVERITY_CLASSES.LOW
                  }`}
                >
                  {incident.severity}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    STATUS_CLASSES[incident.status] || ''
                  }`}
                >
                  {incident.status}
                </span>
                <span className="text-xs text-slate-400">{incident.type}</span>
              </div>
            )}
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close incident drawer"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : isError ? (
            <div className="rounded-lg border border-status-down/40 bg-status-down/10 p-4 text-red-300">
              <p>{error?.message || 'Failed to load incident details.'}</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-2 rounded bg-slate-800 px-3 py-1 font-medium text-slate-100 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                Retry
              </button>
            </div>
          ) : incident ? (
            <>
              <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
                <div>
                  <div className="text-slate-500">Service</div>
                  <div className="mt-0.5 font-medium text-slate-200">
                    {incident.serviceId?.name || 'Platform'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Opened</div>
                  <div className="mt-0.5 font-medium text-slate-200">
                    {formatRelativeTime(incident.openedAt)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">
                    {incident.resolvedAt ? 'Total Duration' : 'Duration'}
                  </div>
                  <div className="mt-0.5 font-medium text-slate-200">
                    {formatDuration(incident.openedAt, incident.resolvedAt)}
                  </div>
                </div>
              </div>

              {incident.status !== 'RESOLVED' && (
                <div className="flex gap-2">
                  {incident.status === 'OPEN' && (
                    <button
                      type="button"
                      disabled={pendingId === incident._id}
                      onClick={() => onAcknowledge(incident._id)}
                      className="flex-1 rounded-lg bg-status-degraded/20 px-3 py-2 font-semibold text-status-degraded hover:bg-status-degraded/30 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      Acknowledge
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={pendingId === incident._id}
                    onClick={() => onResolve(incident._id)}
                    className="flex-1 rounded-lg bg-status-up/20 px-3 py-2 font-semibold text-status-up hover:bg-status-up/30 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    Resolve
                  </button>
                </div>
              )}

              <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                    <h3 className="font-semibold uppercase tracking-wider text-slate-300">
                      AI summary
                    </h3>
                    {incident.aiSummary?.source && (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                        {incident.aiSummary.source === 'LLM' ? 'AI' : 'Template'}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={generateSummary.isPending}
                    onClick={() => generateSummary.mutate(incident._id)}
                    className="rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    {generateSummary.isPending
                      ? 'Generating...'
                      : incident.aiSummary?.text
                        ? 'Regenerate'
                        : 'Generate summary'}
                  </button>
                </div>

                {summaryErrorMsg && (
                  <p role="alert" className="mt-2 text-red-300">
                    {summaryErrorMsg}
                  </p>
                )}

                {generateSummary.isPending ? (
                  <Skeleton className="mt-2.5 h-10 w-full" />
                ) : incident.aiSummary?.text ? (
                  <>
                    <p className="mt-2 leading-relaxed text-slate-200">{incident.aiSummary.text}</p>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      AI-generated hint, verify before acting
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-slate-400">Not generated yet</p>
                )}
              </section>

              <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
                <h3 className="font-semibold uppercase tracking-wider text-slate-300">
                  Related signals
                </h3>
                {signals.length === 0 ? (
                  <p className="mt-2 text-slate-400">No related signals in a 15-minute window</p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {signals.map((sig, idx) => {
                      const meta = SIGNAL_META[sig.kind] || SIGNAL_META.INCIDENT;
                      const Icon = meta.Icon;
                      return (
                        <li
                          key={idx}
                          className="flex items-start justify-between gap-2 rounded-lg bg-slate-950/70 px-2.5 py-2"
                        >
                          <div className="flex items-start gap-2">
                            <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${meta.color}`} />
                            <div>
                              <span className={`font-semibold ${meta.color}`}>{meta.label}: </span>
                              <span className="text-slate-200">{sig.text}</span>
                            </div>
                          </div>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {formatOffset(sig.offsetMinutes)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="mb-2 font-semibold uppercase tracking-wider text-slate-400">
                  Evidence
                </h3>
                {detailEntries.length === 0 ? (
                  <p className="text-slate-400">No evidence details recorded.</p>
                ) : (
                  <dl className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                    {detailEntries.map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-slate-500">{k}</dt>
                        <dd className="font-medium text-slate-200">
                          {v === null || v === undefined ? '—' : String(v)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </section>

              <section>
                <h3 className="mb-2 font-semibold uppercase tracking-wider text-slate-400">
                  Timeline
                </h3>
                <ol className="space-y-3 border-l border-slate-800 pl-4">
                  {(incident.timeline || []).map((entry, idx) => (
                    <li key={idx} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-sky-400"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-200">{entry.event}</span>
                        <span className="text-[11px] text-slate-500">
                          {new Date(entry.at).toLocaleString()}
                        </span>
                      </div>
                      {entry.note && <p className="mt-0.5 text-slate-400">{entry.note}</p>}
                    </li>
                  ))}
                </ol>
              </section>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
