import { useEffect, useState } from 'react';
import { MoreVertical, Plus } from 'lucide-react';
import { formatRelativeTime, isStaleTimestamp } from '../lib/format.js';
import { EmptyState } from './EmptyState.jsx';
import { Skeleton } from './Skeleton.jsx';

const STATUS_BADGE_CLASSES = {
  UP: 'border-status-up/40 bg-status-up/15 text-status-up',
  DEGRADED: 'border-status-degraded/40 bg-status-degraded/15 text-status-degraded',
  DOWN: 'border-status-down/40 bg-status-down/15 text-status-down',
  UNKNOWN: 'border-status-neutral/40 bg-status-neutral/15 text-status-neutral',
};

export function ServiceGrid({
  services = [],
  loading,
  error,
  onRetry,
  onAdd,
  onEdit,
  onToggleActive,
  onDelete,
  onSimulateOutage,
  pendingOutageId,
}) {
  const [now, setNow] = useState(() => Date.now());
  const [openMenuId, setOpenMenuId] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <section aria-label="Services loading" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="mt-2 h-3 w-48" />
            <Skeleton className="mt-5 h-10 w-full" />
          </div>
        ))}
      </section>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-status-down/40 bg-status-down/10 p-5 text-sm text-red-300">
        <p className="font-medium">{error.message || 'Failed to load services.'}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!services.length) {
    return (
      <EmptyState
        message="No services monitored yet. Add an HTTP endpoint to start health checks."
        actionLabel="Add service"
        onAction={onAdd}
      />
    );
  }

  return (
    <section aria-label="Monitored services" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {services.map((svc) => {
        const status = svc.currentStatus || 'UNKNOWN';
        const stale = isStaleTimestamp(svc.lastCheckedAt, now);
        const menuOpen = openMenuId === svc._id;

        return (
          <article
            key={svc._id}
            className={`relative flex flex-col justify-between rounded-xl border bg-slate-900/70 p-5 ${
              svc.isActive ? 'border-slate-800' : 'border-slate-800/60 opacity-75'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-100">{svc.name}</h3>
                  <p className="mt-0.5 truncate text-xs text-slate-400" title={svc.url}>
                    {svc.url}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                      STATUS_BADGE_CLASSES[status] || STATUS_BADGE_CLASSES.UNKNOWN
                    }`}
                  >
                    {status}
                  </span>

                  <div className="relative">
                    <button
                      type="button"
                      aria-label={`Actions for ${svc.name}`}
                      aria-expanded={menuOpen}
                      onClick={() => setOpenMenuId(menuOpen ? null : svc._id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 z-20 mt-1 w-36 rounded-lg border border-slate-700 bg-slate-950 py-1 shadow-xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            onEdit(svc);
                          }}
                          className="block w-full px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            onToggleActive(svc);
                          }}
                          className="block w-full px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
                        >
                          {svc.isActive ? 'Pause' : 'Resume'}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            if (window.confirm(`Delete "${svc.name}" and its check history?`)) {
                              onDelete(svc._id);
                            }
                          }}
                          className="block w-full px-3 py-1.5 text-left text-xs text-red-400 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-slate-500">Latency</div>
                  <div className="font-medium text-slate-200">
                    {svc.lastLatencyMs != null ? `${svc.lastLatencyMs} ms` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">24h Uptime</div>
                  <div className="font-medium text-slate-200">
                    {svc.uptime24hPct != null ? `${svc.uptime24hPct}%` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Last Check</div>
                  <div
                    className={`font-medium ${
                      stale ? 'text-status-degraded' : 'text-slate-300'
                    }`}
                  >
                    {svc.lastCheckedAt ? `checked ${formatRelativeTime(svc.lastCheckedAt, now)}` : 'Never'}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
              <span className="text-xs text-slate-400">
                Simulate Outage {!svc.isActive && '(Paused)'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(svc.simulateOutage)}
                aria-label={`Simulate outage for ${svc.name}`}
                disabled={pendingOutageId === svc._id}
                onClick={() => onSimulateOutage(svc._id, !svc.simulateOutage)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50 ${
                  svc.simulateOutage ? 'bg-status-down' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    svc.simulateOutage ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </article>
        );
      })}

      <button
        type="button"
        onClick={onAdd}
        className="flex min-h-[168px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-900/30 p-5 text-sm font-medium text-slate-300 transition hover:border-sky-500/60 hover:bg-slate-900/60 hover:text-sky-400 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        <Plus className="h-5 w-5" />
        <span>Add service</span>
      </button>
    </section>
  );
}
