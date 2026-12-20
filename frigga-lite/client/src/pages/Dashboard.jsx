import { useState } from 'react';
import { X } from 'lucide-react';
import {
  useAcknowledgeIncident,
  useCreateService,
  useDashboard,
  useDeleteService,
  useResolveIncident,
  useSimulateOutage,
  useUpdateService,
} from '../api/hooks.js';
import { Header } from '../components/Header.jsx';
import { IncidentFeed } from '../components/IncidentFeed.jsx';
import { KpiCards } from '../components/KpiCards.jsx';
import { ServiceGrid } from '../components/ServiceGrid.jsx';
import { ServiceModal } from '../components/ServiceModal.jsx';
import { useToast } from '../components/Toast.jsx';

export function Dashboard() {
  const { showToast } = useToast();
  const { data, isLoading, isError, error, refetch } = useDashboard();

  const createService = useCreateService();
  const updateService = useUpdateService();
  const deleteService = useDeleteService();
  const simulateOutage = useSimulateOutage();
  const acknowledgeIncident = useAcknowledgeIncident();
  const resolveIncident = useResolveIncident();

  const [bannerVisible, setBannerVisible] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [modalServerError, setModalServerError] = useState(null);
  const [pendingOutageId, setPendingOutageId] = useState(null);
  const [pendingIncidentId, setPendingIncidentId] = useState(null);

  const openAddModal = () => {
    setEditingService(null);
    setModalServerError(null);
    setModalOpen(true);
  };

  const openEditModal = (svc) => {
    setEditingService(svc);
    setModalServerError(null);
    setModalOpen(true);
  };

  const handleSaveService = async (payload) => {
    setModalServerError(null);
    try {
      if (editingService) {
        await updateService.mutateAsync({ id: editingService._id, ...payload });
        showToast('Service updated');
      } else {
        await createService.mutateAsync(payload);
        showToast('Service created');
      }
      setModalOpen(false);
    } catch (err) {
      setModalServerError(err);
    }
  };

  const handleToggleActive = async (svc) => {
    try {
      await updateService.mutateAsync({ id: svc._id, isActive: !svc.isActive });
      showToast(svc.isActive ? 'Service paused' : 'Service resumed');
    } catch (err) {
      showToast(err.message || 'Failed to update service', 'error');
    }
  };

  const handleDeleteService = async (id) => {
    try {
      await deleteService.mutateAsync(id);
      showToast('Service deleted');
    } catch (err) {
      showToast(err.message || 'Failed to delete service', 'error');
    }
  };

  const handleSimulateOutage = async (id, enabled) => {
    setPendingOutageId(id);
    try {
      await simulateOutage.mutateAsync({ id, enabled });
      showToast(enabled ? 'Outage simulation enabled' : 'Outage simulation disabled');
    } catch (err) {
      showToast(err.message || 'Failed to toggle outage simulation', 'error');
    } finally {
      setPendingOutageId(null);
    }
  };

  const handleAcknowledge = async (id) => {
    setPendingIncidentId(id);
    try {
      await acknowledgeIncident.mutateAsync(id);
      showToast('Incident acknowledged');
    } catch (err) {
      showToast(err.message || 'Failed to acknowledge incident', 'error');
    } finally {
      setPendingIncidentId(null);
    }
  };

  const handleResolve = async (id) => {
    setPendingIncidentId(id);
    try {
      await resolveIncident.mutateAsync(id);
      showToast('Incident resolved');
    } catch (err) {
      showToast(err.message || 'Failed to resolve incident', 'error');
    } finally {
      setPendingIncidentId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {bannerVisible && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-sky-200">
            <p>
              <span className="font-semibold">Demo tip:</span> You can sign in anytime with{' '}
              <code className="rounded bg-slate-900 px-1.5 py-0.5">demo@frigga-lite.dev</code> and
              toggle <span className="font-semibold">Simulate Outage</span> on any service card to
              watch the 30-second checker open and auto-resolve incidents.
            </p>
            <button
              type="button"
              aria-label="Dismiss demo banner"
              onClick={() => setBannerVisible(false)}
              className="rounded p-0.5 text-sky-300 hover:bg-sky-500/20 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <KpiCards kpis={data?.kpis} loading={isLoading} />

        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
            Monitored Services
          </h2>
          <ServiceGrid
            services={data?.services}
            loading={isLoading}
            error={isError ? error : null}
            onRetry={() => refetch()}
            onAdd={openAddModal}
            onEdit={openEditModal}
            onToggleActive={handleToggleActive}
            onDelete={handleDeleteService}
            onSimulateOutage={handleSimulateOutage}
            pendingOutageId={pendingOutageId}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <IncidentFeed
            onSelect={(id) => showToast(`Selected incident ${id}`)}
            onAcknowledge={handleAcknowledge}
            onResolve={handleResolve}
            pendingId={pendingIncidentId}
          />

          <section
            aria-label="Charts placeholder"
            className="flex min-h-[260px] items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-6 text-center text-sm text-slate-400"
          >
            Latency and Cloud Cost charts will appear here.
          </section>
        </div>
      </main>

      <ServiceModal
        isOpen={modalOpen}
        initialService={editingService}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveService}
        submitting={createService.isPending || updateService.isPending}
        serverError={modalServerError}
      />
    </div>
  );
}
