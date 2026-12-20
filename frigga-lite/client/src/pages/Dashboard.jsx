import { useState } from 'react';
import { LogOut, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import {
  useCreateService,
  useDashboardOverview,
  useDeleteService,
  useSimulateCost,
  useTriggerServiceCheck,
  useUpdateIncidentStatus,
} from '../api/queries.js';
import { KpiCards } from '../components/KpiCards.jsx';
import { ServiceGrid } from '../components/ServiceGrid.jsx';
import { IncidentFeed } from '../components/IncidentFeed.jsx';
import { IncidentDrawer } from '../components/IncidentDrawer.jsx';
import { LatencyChart } from '../components/LatencyChart.jsx';
import { CostChart } from '../components/CostChart.jsx';

export function Dashboard() {
  const { user, logout } = useAuth();
  const { data, isLoading, isError, refetch, isFetching } = useDashboardOverview();
  const createService = useCreateService();
  const triggerCheck = useTriggerServiceCheck();
  const deleteService = useDeleteService();
  const updateIncident = useUpdateIncidentStatus();
  const simulateCost = useSimulateCost();

  const [selectedIncident, setSelectedIncident] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [checkingId, setCheckingId] = useState(null);
  const [newService, setNewService] = useState({
    name: '',
    url: 'https://httpbin.org/status/200',
    environment: 'prod',
    region: 'us-east-1',
    latencyThresholdMs: 800,
    monthlyBudgetUsd: 200,
  });

  const handleAddService = async (e) => {
    e.preventDefault();
    await createService.mutateAsync(newService);
    setNewService({
      name: '',
      url: 'https://httpbin.org/status/200',
      environment: 'prod',
      region: 'us-east-1',
      latencyThresholdMs: 800,
      monthlyBudgetUsd: 200,
    });
    setShowAddModal(false);
  };

  const handleRunCheck = async (serviceId) => {
    setCheckingId(serviceId);
    try {
      await triggerCheck.mutateAsync(serviceId);
    } finally {
      setCheckingId(null);
    }
  };

  const handleTransitionIncident = async (incidentId, status) => {
    const updated = await updateIncident.mutateAsync({ incidentId, status });
    setSelectedIncident(updated.status === 'resolved' ? null : updated);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-sky-400" />
            <div>
              <span className="text-base font-bold tracking-tight">Frigga Lite</span>
              <span className="ml-2 rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                Reliability & FinOps
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Service
            </button>
            <div className="hidden text-xs text-slate-400 sm:block">{user?.email}</div>
            <button
              type="button"
              onClick={logout}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {isLoading ? (
          <div className="py-16 text-center text-sm text-slate-400">Loading telemetry...</div>
        ) : isError ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-300">
            Unable to load dashboard data. Ensure the API server and MongoDB are running.
          </div>
        ) : (
          <>
            <KpiCards kpis={data?.kpis} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <LatencyChart data={data?.latencySeries} />
              <CostChart data={data?.costSeries} />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                    Monitored Services
                  </h2>
                </div>
                <ServiceGrid
                  services={data?.services}
                  checkingId={checkingId}
                  onCheckService={handleRunCheck}
                  onSimulateSpike={(serviceId) => simulateCost.mutate({ serviceId, spike: true })}
                  onDeleteService={(serviceId) => deleteService.mutate(serviceId)}
                />
              </div>

              <div>
                <IncidentFeed
                  incidents={data?.incidents}
                  onSelectIncident={setSelectedIncident}
                />
              </div>
            </div>
          </>
        )}
      </main>

      <IncidentDrawer
        incident={selectedIncident}
        onClose={() => setSelectedIncident(null)}
        onTransition={handleTransitionIncident}
        isUpdating={updateIncident.isPending}
      />

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-slate-100">Add Monitored Service</h2>
            <form onSubmit={handleAddService} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">Service Name</label>
                <input
                  type="text"
                  required
                  value={newService.name}
                  onChange={(e) => setNewService({ ...newService, name: e.target.value })}
                  placeholder="Payments API"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Endpoint URL</label>
                <input
                  type="url"
                  required
                  value={newService.url}
                  onChange={(e) => setNewService({ ...newService, url: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300">Environment</label>
                  <select
                    value={newService.environment}
                    onChange={(e) => setNewService({ ...newService, environment: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="prod">prod</option>
                    <option value="staging">staging</option>
                    <option value="dev">dev</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">Budget (USD/mo)</label>
                  <input
                    type="number"
                    min={0}
                    value={newService.monthlyBudgetUsd}
                    onChange={(e) =>
                      setNewService({ ...newService, monthlyBudgetUsd: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createService.isPending}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {createService.isPending ? 'Saving...' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
