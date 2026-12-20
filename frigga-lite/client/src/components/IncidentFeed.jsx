import { AlertCircle, ChevronRight } from 'lucide-react';
import { SEVERITY_STYLES, formatRelativeTime } from '../utils/format.js';

export function IncidentFeed({ incidents = [], onSelectIncident }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Active Incidents
        </h2>
        <span className="text-xs text-slate-400">{incidents.length} open</span>
      </div>

      {!incidents.length ? (
        <div className="mt-6 flex flex-col items-center justify-center py-6 text-center text-sm text-slate-400">
          <AlertCircle className="mb-2 h-6 w-6 text-emerald-400" />
          No active incidents. All monitored services are operating normally.
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-800">
          {incidents.map((incident) => (
            <li key={incident._id}>
              <button
                type="button"
                onClick={() => onSelectIncident(incident)}
                className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-slate-800/40 px-2 rounded-lg"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        SEVERITY_STYLES[incident.severity] || SEVERITY_STYLES.medium
                      }`}
                    >
                      {incident.severity}
                    </span>
                    <span className="text-xs text-slate-400">
                      {incident.serviceId?.name || 'Service'} · {formatRelativeTime(incident.openedAt)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-slate-100">
                    {incident.title}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
