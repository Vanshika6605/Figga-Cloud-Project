import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

function isValidHttpUrl(val) {
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function ServiceModal({ isOpen, initialService, onClose, onSubmit, submitting, serverError }) {
  const [form, setForm] = useState({
    name: '',
    url: 'https://',
    expectedStatus: 200,
    latencyThresholdMs: 800,
  });
  const [clientError, setClientError] = useState(null);
  const dialogRef = useRef(null);
  const firstInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setClientError(null);
    if (initialService) {
      setForm({
        name: initialService.name ?? '',
        url: initialService.url ?? 'https://',
        expectedStatus: initialService.expectedStatus ?? 200,
        latencyThresholdMs: initialService.latencyThresholdMs ?? 800,
      });
    } else {
      setForm({ name: '', url: 'https://', expectedStatus: 200, latencyThresholdMs: 800 });
    }
    setTimeout(() => firstInputRef.current?.focus(), 0);
  }, [isOpen, initialService]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeError = clientError || serverError;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const details = [];
    const name = form.name.trim();
    const url = form.url.trim();
    const expectedStatus = Number(form.expectedStatus);
    const latencyThresholdMs = Number(form.latencyThresholdMs);

    if (name.length < 1 || name.length > 60) {
      details.push({ path: 'name', message: 'Name must be 1 to 60 characters' });
    }
    if (!isValidHttpUrl(url) || url.length > 2048) {
      details.push({ path: 'url', message: 'Must be a valid http or https URL' });
    }
    if (!Number.isInteger(expectedStatus) || expectedStatus < 100 || expectedStatus > 599) {
      details.push({ path: 'expectedStatus', message: 'Expected status must be 100–599' });
    }
    if (
      !Number.isInteger(latencyThresholdMs) ||
      latencyThresholdMs < 50 ||
      latencyThresholdMs > 30000
    ) {
      details.push({ path: 'latencyThresholdMs', message: 'Latency threshold must be 50–30000 ms' });
    }

    if (details.length > 0) {
      setClientError({ message: 'Invalid input', details });
      return;
    }

    setClientError(null);
    await onSubmit({ name, url, expectedStatus, latencyThresholdMs });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="service-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="service-modal-title" className="text-lg font-semibold text-slate-100">
            {initialService ? 'Edit Service' : 'Add Service'}
          </h2>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {activeError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-status-down/40 bg-status-down/10 px-3 py-2 text-xs text-red-300"
          >
            <div className="font-medium">{activeError.message}</div>
            {Array.isArray(activeError.details) && activeError.details.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {activeError.details.map((d, idx) => (
                  <li key={`${d.path}-${idx}`}>
                    {d.path ? `${d.path}: ` : ''}
                    {d.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="svc-name" className="block text-xs font-medium text-slate-300">
              Name
            </label>
            <input
              ref={firstInputRef}
              id="svc-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Core API"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="svc-url" className="block text-xs font-medium text-slate-300">
              URL
            </label>
            <input
              id="svc-url"
              type="url"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="https://api.example.com/health"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="svc-status" className="block text-xs font-medium text-slate-300">
                Expected Status
              </label>
              <input
                id="svc-status"
                type="number"
                value={form.expectedStatus}
                onChange={(e) => setForm({ ...form, expectedStatus: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="svc-threshold" className="block text-xs font-medium text-slate-300">
                Latency Threshold (ms)
              </label>
              <input
                id="svc-threshold"
                type="number"
                value={form.latencyThresholdMs}
                onChange={(e) => setForm({ ...form, latencyThresholdMs: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {submitting ? 'Saving...' : initialService ? 'Save Changes' : 'Create Service'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
