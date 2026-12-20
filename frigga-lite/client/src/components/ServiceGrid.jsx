import { Play, Trash2, Zap } from 'lucide-react';
import { STATUS_STYLES, formatRelativeTime } from '../utils/format.js';

export function ServiceGrid({
  services = [],
  onCheckService,
  onSimulateSpike,
  onDeleteService,
  checkingId,
}) {
  if (!services.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
        No services registered yet. Add your first HTTP endpoint to begin monitoring.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {services.map((service) => (
        <div
          key={service._id}
          className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-5"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-100">{service.name}</h3>
                <p className="mt-0.5 truncate text-xs text-slate-400 max-w-[230px]" title={service.url}>
                  {service.url}
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                  STATUS_STYLES[service.status] || STATUS_STYLES.unknown
                }`}
              >
                {service.status}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-xs text-slate-400">
              <div>
                <div className="text-slate-500">Env</div>
                <div className="font-medium text-slate-200 uppercase">{service.environment}</div>
              </div>
              <div>
                <div className="text-slate-500">Latency</div>
                <div className="font-medium text-slate-200">
                  {service.lastLatencyMs != null ? `${service.lastLatencyMs} ms` : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Checked</div>
                <div className="font-medium text-slate-200">
                  {formatRelativeTime(service.lastCheckedAt)}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onCheckService(service._id)}
                disabled={checkingId === service._id}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 text-emerald-400" />
                {checkingId === service._id ? 'Probing...' : 'Run Check'}
              </button>
              <button
                type="button"
                onClick={() => onSimulateSpike(service._id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-slate-700"
                title="Simulate a cost spike for this service"
              >
                <Zap className="h-3.5 w-3.5" />
                Cost Spike
              </button>
            </div>
            <button
              type="button"
              onClick={() => onDeleteService(service._id)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
              title="Delete service"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
