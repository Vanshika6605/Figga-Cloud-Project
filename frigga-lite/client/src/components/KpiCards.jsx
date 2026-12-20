import { Activity, AlertTriangle, DollarSign, Server } from 'lucide-react';
import { formatUsd } from '../utils/format.js';

export function KpiCards({ kpis = {} }) {
  const cards = [
    {
      label: 'Monitored Services',
      value: kpis.totalServices ?? 0,
      sub: `${kpis.healthyServices ?? 0} healthy · ${kpis.downServices ?? 0} down`,
      icon: Server,
      accent: 'text-sky-400',
    },
    {
      label: 'Platform Uptime',
      value: `${kpis.uptimePct ?? 100}%`,
      sub: `Avg latency ${kpis.avgLatencyMs ?? 0} ms`,
      icon: Activity,
      accent: 'text-emerald-400',
    },
    {
      label: 'Open Incidents',
      value: kpis.openIncidents ?? 0,
      sub: kpis.openIncidents > 0 ? 'Requires attention' : 'All systems nominal',
      icon: AlertTriangle,
      accent: kpis.openIncidents > 0 ? 'text-rose-400' : 'text-emerald-400',
    },
    {
      label: 'Simulated Spend',
      value: formatUsd(kpis.totalSpendUsd ?? 0),
      sub: `${kpis.costAnomalies ?? 0} cost anomalies detected`,
      icon: DollarSign,
      accent: kpis.costAnomalies > 0 ? 'text-amber-400' : 'text-violet-400',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {card.label}
              </span>
              <Icon className={`h-4 w-4 ${card.accent}`} />
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-100">{card.value}</div>
            <div className="mt-1 text-xs text-slate-400">{card.sub}</div>
          </div>
        );
      })}
    </div>
  );
}
