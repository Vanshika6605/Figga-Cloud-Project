import axios from 'axios';
import { clearAuthStorage, getStoredToken } from '../lib/auth.js';

const AUTH_EXEMPT_PATHS = ['/api/auth/login', '/api/auth/register'];

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function normalizeApiError(error) {
  const serverErr = error?.response?.data?.error;
  if (serverErr && typeof serverErr.message === 'string') {
    return {
      code: serverErr.code || 'REQUEST_ERROR',
      message: serverErr.message,
      details: serverErr.details ?? null,
    };
  }

  if (!error?.response) {
    return {
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Please check your connection and try again.',
      details: null,
    };
  }

  return {
    code: 'HTTP_ERROR',
    message: error.message || 'An unexpected error occurred.',
    details: null,
  };
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const isAuthAttempt = AUTH_EXEMPT_PATHS.some((path) => requestUrl.includes(path));

    if (status === 401 && !isAuthAttempt) {
      clearAuthStorage();
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);
