import { formatCents } from '../lib/format.js';
import { Skeleton } from './Skeleton.jsx';

export function KpiCards({ kpis, loading }) {
  if (loading) {
    return (
      <section aria-label="Key metrics loading" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-7 w-20" />
            <Skeleton className="mt-2 h-3 w-28" />
          </div>
        ))}
      </section>
    );
  }

  const totalServices = kpis?.totalServices ?? 0;
  const up = kpis?.up ?? 0;
  const down = kpis?.down ?? 0;
  const openIncidents = kpis?.openIncidents ?? 0;
  const todaySpendCents = kpis?.todaySpendCents ?? 0;
  const dailyBudgetCents = kpis?.dailyBudgetCents ?? 12000;
  const mttrMinutes = kpis?.mttrMinutes ?? null;

  const spendPct = dailyBudgetCents > 0 ? Math.round((todaySpendCents / dailyBudgetCents) * 100) : 0;
  const barWidthPct = Math.min(100, Math.max(0, spendPct));
  const barColor =
    spendPct > 100
      ? 'bg-status-down'
      : spendPct > 80
        ? 'bg-status-degraded'
        : 'bg-status-up';

  return (
    <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Services Up
        </div>
        <div className="mt-2 text-2xl font-semibold text-slate-100">
          {up} <span className="text-sm font-normal text-slate-400">/ {totalServices}</span>
        </div>
        <div className="mt-1 text-xs text-slate-400">Healthy endpoints</div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Services Down
        </div>
        <div
          className={`mt-2 text-2xl font-semibold ${
            down > 0 ? 'text-status-down' : 'text-slate-100'
          }`}
        >
          {down}
        </div>
        <div className="mt-1 text-xs text-slate-400">
          {down > 0 ? 'Attention required' : 'No outages'}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Open Incidents
        </div>
        <div
          className={`mt-2 text-2xl font-semibold ${
            openIncidents > 0 ? 'text-status-degraded' : 'text-slate-100'
          }`}
        >
          {openIncidents}
        </div>
        <div className="mt-1 text-xs text-slate-400">Active or acknowledged</div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Today&apos;s Spend
        </div>
        <div className="mt-2 text-sm font-semibold text-slate-100">
          {formatCents(todaySpendCents)}{' '}
          <span className="font-normal text-slate-400">of {formatCents(dailyBudgetCents)}</span>
        </div>
        <div
          role="progressbar"
          aria-label="Daily budget usage"
          aria-valuenow={spendPct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800"
        >
          <div className={`h-full transition-all ${barColor}`} style={{ width: `${barWidthPct}%` }} />
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
          MTTR (7d)
        </div>
        <div className="mt-2 text-2xl font-semibold text-slate-100">
          {mttrMinutes === null ? 'No data' : `${mttrMinutes} min`}
        </div>
        <div className="mt-1 text-xs text-slate-400">Mean time to resolve</div>
      </div>
    </section>
  );
}
