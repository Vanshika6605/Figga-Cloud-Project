import { LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';

export function Header() {
  const { user, logout } = useAuth();

  return (
    <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 shrink-0 text-sky-400" />
          <span className="text-base font-bold tracking-tight text-slate-100">Frigga-Lite</span>
        </div>

        <div className="flex items-center gap-3">
          <span className="max-w-[140px] truncate text-xs font-medium text-slate-300 sm:max-w-xs sm:text-sm">
            {user?.name}
          </span>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
