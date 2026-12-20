import { useDashboard } from '../api/hooks.js';
import { Header } from '../components/Header.jsx';

export function Dashboard() {
  const { data, isLoading, isError, error, refetch, isFetching } = useDashboard();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {isLoading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
            Loading dashboard data...
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-status-down/40 bg-status-down/10 p-6 text-sm text-red-300">
            <p className="font-medium">{error?.message || 'Failed to load dashboard data.'}</p>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="mt-3 rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50"
            >
              {isFetching ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        ) : (
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:p-6">
            <h1 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
              Dashboard API Payload
            </h1>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs leading-relaxed text-slate-200">
              {JSON.stringify(data, null, 2)}
            </pre>
          </section>
        )}
      </main>
    </div>
  );
}
