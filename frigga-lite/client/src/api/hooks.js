import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const { data } = await api.get('/api/dashboard');
      return data;
    },
    refetchInterval: 10000,
    placeholderData: keepPreviousData,
  });
}

export function useIncidents(tab = 'active') {
  return useQuery({
    queryKey: ['incidents', tab],
    queryFn: async () => {
      const params = { limit: 50 };
      if (tab === 'resolved') {
        params.status = 'RESOLVED';
      }
      const { data } = await api.get('/api/incidents', { params });
      if (tab === 'active') {
        return {
          ...data,
          items: data.items.filter((item) => item.active),
        };
      }
      return data;
    },
    refetchInterval: 10000,
    placeholderData: keepPreviousData,
  });
}

export function useCreateService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const { data } = await api.post('/api/services', payload);
      return data.service;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useUpdateService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }) => {
      const { data } = await api.patch(`/api/services/${id}`, updates);
      return data.service;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
    },
  });
}

export function useDeleteService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id) => {
      await api.delete(`/api/services/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
    },
  });
}

export function useSimulateOutage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, enabled }) => {
      const { data } = await api.post(`/api/services/${id}/simulate-outage`, { enabled });
      return data.service;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useIncident(id) {
  return useQuery({
    queryKey: ['incident', id],
    queryFn: async () => {
      const { data } = await api.get(`/api/incidents/${id}`);
      return data;
    },
    enabled: Boolean(id),
  });
}

export function useGenerateSummary() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id) => {
      const { data } = await api.post(`/api/incidents/${id}/summary`);
      return data.aiSummary;
    },
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['incident', id] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

function applyOptimisticIncidentStatus(qc, id, nextStatus) {
  const prevDashboard = qc.getQueryData(['dashboard']);
  const prevIncidents = qc.getQueriesData({ queryKey: ['incidents'] });

  const isActive = nextStatus !== 'RESOLVED';

  if (prevDashboard) {
    qc.setQueryData(['dashboard'], (old) => {
      if (!old) return old;
      const updatedOpen = isActive
        ? old.openIncidents.map((inc) => (inc._id === id ? { ...inc, status: nextStatus } : inc))
        : old.openIncidents.filter((inc) => inc._id !== id);
      return {
        ...old,
        openIncidents: updatedOpen,
        kpis: {
          ...old.kpis,
          openIncidents: updatedOpen.length,
        },
      };
    });
  }

  for (const [queryKey] of prevIncidents) {
    qc.setQueryData(queryKey, (old) => {
      if (!old?.items) return old;
      const tab = queryKey[1];
      const nextItems = old.items
        .map((inc) => (inc._id === id ? { ...inc, status: nextStatus, active: isActive } : inc))
        .filter((inc) => (tab === 'active' ? inc.active : true));
      return { ...old, items: nextItems };
    });
  }

  return { prevDashboard, prevIncidents };
}

export function useAcknowledgeIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id) => {
      const { data } = await api.patch(`/api/incidents/${id}/acknowledge`);
      return data.incident;
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ['dashboard'] });
      await qc.cancelQueries({ queryKey: ['incidents'] });
      return applyOptimisticIncidentStatus(qc, id, 'ACKNOWLEDGED');
    },
    onError: (_err, _id, context) => {
      if (context?.prevDashboard) {
        qc.setQueryData(['dashboard'], context.prevDashboard);
      }
      if (context?.prevIncidents) {
        for (const [queryKey, data] of context.prevIncidents) {
          qc.setQueryData(queryKey, data);
        }
      }
    },
    onSettled: (_data, _err, id) => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
      qc.invalidateQueries({ queryKey: ['incident', id] });
    },
  });
}

export function useResolveIncident() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id) => {
      const { data } = await api.patch(`/api/incidents/${id}/resolve`);
      return data.incident;
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ['dashboard'] });
      await qc.cancelQueries({ queryKey: ['incidents'] });
      return applyOptimisticIncidentStatus(qc, id, 'RESOLVED');
    },
    onError: (_err, _id, context) => {
      if (context?.prevDashboard) {
        qc.setQueryData(['dashboard'], context.prevDashboard);
      }
      if (context?.prevIncidents) {
        for (const [queryKey, data] of context.prevIncidents) {
          qc.setQueryData(queryKey, data);
        }
      }
    },
    onSettled: (_data, _err, id) => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
      qc.invalidateQueries({ queryKey: ['incident', id] });
    },
  });
}

export function useSimulateCostSpike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ serviceName, multiplier }) => {
      const { data } = await api.post('/api/costs/simulate-spike', { serviceName, multiplier });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['incidents'] });
    },
  });
}
