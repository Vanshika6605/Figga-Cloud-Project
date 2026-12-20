import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

export function useDashboardOverview() {
  return useQuery({
    queryKey: ['dashboard', 'overview'],
    queryFn: async () => {
      const { data } = await api.get('/dashboard/overview');
      return data.data;
    },
    refetchInterval: 30_000,
  });
}

export function useCreateService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const { data } = await api.post('/services', payload);
      return data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useTriggerServiceCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (serviceId) => {
      const { data } = await api.post(`/services/${serviceId}/check`);
      return data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDeleteService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (serviceId) => {
      const { data } = await api.delete(`/services/${serviceId}`);
      return data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useUpdateIncidentStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ incidentId, status }) => {
      const { data } = await api.patch(`/incidents/${incidentId}/status`, { status });
      return data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useSimulateCost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ serviceId, spike = false }) => {
      const { data } = await api.post('/costs/simulate', { serviceId, spike });
      return data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
