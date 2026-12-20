import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from './EmptyState.jsx';

const CLOUD_SERVICES = [
  { key: 'EC2', color: '#0072B2' },
  { key: 'RDS', color: '#E69F00' },
  { key: 'S3', color: '#009E73' },
  { key: 'Lambda', color: '#CC79A7' },
  { key: 'CloudFront', color: '#56B4E9' },
];

function CostTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs shadow-xl">
      <div className="font-semibold text-slate-200">{row.date}</div>
      <div className="mt-1.5 space-y-0.5">
        {CLOUD_SERVICES.map(({ key, color }) => (
          <div key={key} className="flex items-center justify-between gap-4 text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
              {key}
            </span>
            <span className="font-medium">${Number(row[key] || 0).toFixed(2)}</span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 border-t border-slate-800 pt-1 font-semibold text-slate-100">
        Total: ${Number(row.totalDollars || 0).toFixed(2)}
      </div>
      {row.overBudget && (
        <div className="mt-0.5 font-semibold text-status-down">Over budget</div>
      )}
    </div>
  );
}

export function CostChart({ costSeries = [], budgetCents = 12000, onSimulateSpike }) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [spikeService, setSpikeService] = useState('RDS');
  const [spiking, setSpiking] = useState(false);

  const budgetDollars = Number((budgetCents / 100).toFixed(2));

  const chartData = costSeries.map((day) => {
    const entry = {
      date: day.date.slice(5),
      fullDate: day.date,
      overBudget: Boolean(day.overBudget),
      totalDollars: (day.totalCents || 0) / 100,
    };
    for (const { key } of CLOUD_SERVICES) {
      entry[key] = Number((((day.byService?.[key] || 0) / 100)).toFixed(2));
    }
    return entry;
  });

  const handleSpike = async () => {
    if (!onSimulateSpike) return;
    setSpiking(true);
    try {
      await onSimulateSpike(spikeService, 8);
      setPopoverOpen(false);
    } finally {
      setSpiking(false);
    }
  };

  return (
    <section aria-label="Cloud cost chart" className="relative rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
          Daily Cloud Spend (7d)
        </h2>

        <div className="relative">
          <button
            type="button"
            aria-expanded={popoverOpen}
            onClick={() => setPopoverOpen((v) => !v)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            Demo controls
          </button>

          {popoverOpen && (
            <div
              role="dialog"
              aria-label="Cost spike simulator"
              className="absolute right-0 z-20 mt-2 w-60 rounded-xl border border-slate-700 bg-slate-950 p-3.5 shadow-2xl"
            >
              <label htmlFor="spike-service-select" className="block text-xs font-medium text-slate-300">
                Service
              </label>
              <select
                id="spike-service-select"
                value={spikeService}
                onChange={(e) => setSpikeService(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {CLOUD_SERVICES.map(({ key }) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={spiking}
                onClick={handleSpike}
                className="mt-3 w-full rounded-lg bg-status-degraded px-3 py-1.5 text-xs font-semibold text-slate-950 hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                {spiking ? 'Simulating...' : 'Simulate cost spike (x8)'}
              </button>
            </div>
          )}
        </div>
      </div>

      {!chartData.length ? (
        <EmptyState message="No cost telemetry recorded yet." />
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} unit="$" />
              <Tooltip content={<CostTooltip />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <ReferenceLine
                y={budgetDollars}
                stroke="#ef4444"
                strokeDasharray="4 4"
                label={{
                  value: `Budget $${budgetDollars}`,
                  position: 'insideTopRight',
                  fill: '#ef4444',
                  fontSize: 10,
                }}
              />
              {CLOUD_SERVICES.map(({ key, color }, svcIdx) => (
                <Bar key={key} dataKey={key} stackId="cost" fill={color} isAnimationActive={false}>
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`${key}-${idx}`}
                      stroke={entry.overBudget && svcIdx === CLOUD_SERVICES.length - 1 ? '#ef4444' : 'none'}
                      strokeWidth={entry.overBudget && svcIdx === CLOUD_SERVICES.length - 1 ? 2 : 0}
                    />
                  ))}
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
