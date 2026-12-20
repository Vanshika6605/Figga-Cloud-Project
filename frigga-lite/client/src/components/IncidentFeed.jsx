import { useState } from 'react';
import { useIncidents } from '../api/hooks.js';
import { formatRelativeTime } from '../lib/format.js';
import { EmptyState } from './EmptyState.jsx';
import { Skeleton } from './Skeleton.jsx';

const TABS = [
  { id: 'active', label: 'Active' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'all', label: 'All' },
];

const SEVERITY_CLASSES = {
  CRITICAL: 'border-status-down/40 bg-status-down/15 text-status-down',
  HIGH: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  MEDIUM: 'border-status-degraded/40 bg-status-degraded/15 text-status-degraded',
  LOW: 'border-status-neutral/40 bg-status-neutral/15 text-slate-300',
};

const STATUS_CLASSES = {
  OPEN: 'text-status-down',
  ACKNOWLEDGED: 'text-status-degraded',
  RESOLVED: 'text-status-up',
};

export function IncidentFeed({ onSelect, onAcknowledge, onResolve, pendingId }) {
  const [tab, setTab] = useState('active');
  const { data, isLoading, isError, error, refetch } = useIncidents(tab);
  const items = data?.items ?? [];

  return (
    <section aria-label="Incident feed" className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
          Incidents
        </h2>
        <div role="tablist" aria-label="Incident status filter" className="flex gap-1 rounded-lg bg-slate-950 p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                tab === t.id ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        {isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-status-down/40 bg-status-down/10 p-4 text-xs text-red-300">
            <p>{error?.message || 'Failed to load incidents.'}</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-2 rounded bg-slate-800 px-2.5 py-1 font-medium text-slate-100 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Retry
            </button>
          </div>
        ) : !items.length ? (
          <EmptyState message={`No ${tab} incidents found.`} />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="pb-2 font-medium">Severity</th>
                    <th className="pb-2 font-medium">Incident</th>
                    <th className="pb-2 font-medium">Service</th>
                    <th className="pb-2 font-medium">Age</th>
                    <th className="pb-2 font-medium">Status</th>
                    <th className="pb-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {items.map((inc) => (
                    <tr
                      key={inc._id}
                      onClick={() => onSelect(inc._id)}
                      className="cursor-pointer transition hover:bg-slate-800/40"
                    >
                      <td className="py-3 pr-2">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            SEVERITY_CLASSES[inc.severity] || SEVERITY_CLASSES.LOW
                          }`}
                        >
                          {inc.severity}
                        </span>
                      </td>
                      <td className="py-3 pr-2">
                        <div className="font-medium text-slate-100">{inc.title}</div>
                        <div className="text-[11px] text-slate-400">{inc.type}</div>
                      </td>
                      <td className="py-3 pr-2 text-slate-300">
                        {inc.serviceId?.name || 'Platform'}
                      </td>
                      <td className="py-3 pr-2 text-slate-400">
                        {formatRelativeTime(inc.openedAt)}
                      </td>
                      <td className={`py-3 pr-2 font-semibold ${STATUS_CLASSES[inc.status] || ''}`}>
                        {inc.status}
                      </td>
                      <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex gap-1.5">
                          {inc.status === 'OPEN' && (
                            <button
                              type="button"
                              disabled={pendingId === inc._id}
                              onClick={() => onAcknowledge(inc._id)}
                              className="rounded-md bg-status-degraded/20 px-2 py-1 text-[11px] font-medium text-status-degraded hover:bg-status-degraded/30 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-400"
                            >
                              Acknowledge
                            </button>
                          )}
                          {inc.status !== 'RESOLVED' && (
                            <button
                              type="button"
                              disabled={pendingId === inc._id}
                              onClick={() => onResolve(inc._id)}
                              className="rounded-md bg-status-up/20 px-2 py-1 text-[11px] font-medium text-status-up hover:bg-status-up/30 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-400"
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards */}
            <div className="space-y-3 md:hidden">
              {items.map((inc) => (
                <div
                  key={inc._id}
                  onClick={() => onSelect(inc._id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(inc._id);
                    }
                  }}
                  className="cursor-pointer rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        SEVERITY_CLASSES[inc.severity] || SEVERITY_CLASSES.LOW
                      }`}
                    >
                      {inc.severity}
                    </span>
                    <span className={`text-[11px] font-semibold ${STATUS_CLASSES[inc.status] || ''}`}>
                      {inc.status}
                    </span>
                  </div>
                  <div className="mt-2 text-sm font-medium text-slate-100">{inc.title}</div>
                  <div className="mt-1 text-xs text-slate-400">
                    {inc.serviceId?.name || 'Platform'} · {inc.type} · {formatRelativeTime(inc.openedAt)}
                  </div>
                  {inc.status !== 'RESOLVED' && (
                    <div className="mt-3 flex gap-2" onClick={(e) => e.stopPropagation()}>
                      {inc.status === 'OPEN' && (
                        <button
                          type="button"
                          disabled={pendingId === inc._id}
                          onClick={() => onAcknowledge(inc._id)}
                          className="rounded-md bg-status-degraded/20 px-2.5 py-1 text-xs font-medium text-status-degraded hover:bg-status-degraded/30 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-400"
                        >
                          Acknowledge
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={pendingId === inc._id}
                        onClick={() => onResolve(inc._id)}
                        className="rounded-md bg-status-up/20 px-2.5 py-1 text-xs font-medium text-status-up hover:bg-status-up/30 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-400"
                      >
                        Resolve
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
