import { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from './EmptyState.jsx';

function formatTimeHHMM(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function LatencyTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs shadow-xl">
      <div className="font-medium text-slate-200">{point.time}</div>
      <div className="mt-1 text-slate-300">
        Latency: <span className="font-semibold">{point.latencyMs != null ? `${point.latencyMs} ms` : 'N/A'}</span>
      </div>
      <div className={`mt-0.5 font-semibold ${point.ok ? 'text-status-up' : 'text-status-down'}`}>
        {point.ok ? 'OK' : 'FAILED'}
      </div>
    </div>
  );
}

export function LatencyChart({ series = {}, services = [] }) {
  const [selectedId, setSelectedId] = useState('');

  useEffect(() => {
    if (!services.length) {
      setSelectedId('');
      return;
    }
    if (!selectedId || !services.some((s) => s._id === selectedId)) {
      setSelectedId(services[0]._id);
    }
  }, [services, selectedId]);

  const selectedService = services.find((s) => s._id === selectedId) || services[0];
  const rawPoints = selectedService ? series[selectedService._id] || [] : [];

  const chartData = rawPoints.map((pt) => ({
    time: formatTimeHHMM(pt.ts),
    latencyMs: pt.ok ? pt.latencyMs : null,
    ok: Boolean(pt.ok),
  }));

  const failedPoints = chartData.filter((pt) => !pt.ok);

  return (
    <section aria-label="Latency chart" className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
          Latency (Last 60m)
        </h2>

        {services.length > 0 && (
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span className="sr-only">Select service for latency chart</span>
            <select
              aria-label="Select service for latency chart"
              value={selectedService?._id || ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              {services.map((svc) => (
                <option key={svc._id} value={svc._id}>
                  {svc.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {!services.length || !chartData.length ? (
        <EmptyState message="No latency checks recorded in the last hour." />
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} unit="ms" />
              <Tooltip content={<LatencyTooltip />} />
              {selectedService?.latencyThresholdMs != null && (
                <ReferenceLine
                  y={selectedService.latencyThresholdMs}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  label={{
                    value: `${selectedService.latencyThresholdMs}ms`,
                    position: 'insideTopRight',
                    fill: '#f59e0b',
                    fontSize: 10,
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey="latencyMs"
                stroke="#38bdf8"
                strokeWidth={2}
                dot={{ r: 2.5, fill: '#38bdf8' }}
                connectNulls={false}
                isAnimationActive={false}
              />
              {failedPoints.map((pt, idx) => (
                <ReferenceDot
                  key={`fail-${pt.time}-${idx}`}
                  x={pt.time}
                  y={0}
                  r={4}
                  fill="#ef4444"
                  stroke="#0f172a"
                  strokeWidth={1}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
