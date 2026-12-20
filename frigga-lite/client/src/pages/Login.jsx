import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const validateClient = () => {
    const details = [];
    if (!EMAIL_RE.test(form.email.trim())) {
      details.push({ path: 'email', message: 'Valid email is required' });
    }
    if (!form.password) {
      details.push({ path: 'password', message: 'Password is required' });
    }
    return details;
  };

  const handleDemoFill = () => {
    setForm({ email: 'demo@frigga-lite.dev', password: 'Demo1234!' });
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clientDetails = validateClient();
    if (clientDetails.length > 0) {
      setError({ code: 'VALIDATION_ERROR', message: 'Invalid input', details: clientDetails });
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await login({ email: form.email.trim(), password: form.password });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl sm:p-8">
        <div className="flex items-center gap-2 text-sky-400">
          <ShieldCheck className="h-6 w-6" />
          <span className="text-lg font-bold tracking-tight text-slate-100">Frigga-Lite</span>
        </div>
        <h1 className="mt-4 text-xl font-semibold text-slate-100">Sign in to your console</h1>
        <p className="mt-1 text-sm text-slate-400">
          Monitor service health, incidents, and cloud spend.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-status-down/40 bg-status-down/10 px-3.5 py-2.5 text-sm text-red-300"
          >
            <div className="font-medium">{error.message}</div>
            {Array.isArray(error.details) && error.details.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-red-200">
                {error.details.map((d, idx) => (
                  <li key={`${d.path}-${idx}`}>
                    {d.path ? `${d.path}: ` : ''}
                    {d.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-slate-300">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-slate-300">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={handleDemoFill}
            disabled={submitting}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            Use demo account
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          Need an account?{' '}
          <Link to="/register" className="font-medium text-sky-400 hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
