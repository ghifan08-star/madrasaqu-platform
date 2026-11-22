import React from 'react';
import { useAuth } from './context/AuthContext.js';
import { WorkspaceProvider } from './context/WorkspaceContext.js';
import { LoginScreen } from './components/auth/LoginScreen.js';
import { AppShell } from './components/layout/AppShell.js';

export const App: React.FC = () => {
  const { userContext, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen w-screen bg-[#F1F5F9] dark:bg-slate-950 flex items-center justify-center text-slate-800 dark:text-slate-100 transition-colors duration-200">
        <div className="flex flex-col items-center gap-3.5 p-6 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-theme-sm">
          <div className="relative flex items-center justify-center">
            <img
              src="/images/icon-madrasaqu.svg"
              alt="Madrasaqu"
              className="w-10 h-10 object-contain rounded-xl drop-shadow-2xs"
            />
            <svg
              className="animate-spin absolute -inset-2.5 h-15 w-15 text-blue-600 dark:text-blue-400"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-20"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="3"
              />
              <path
                className="opacity-80"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          </div>
          <div className="text-center mt-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
              Menyiapkan ruang kerja Madrasaqu...
            </span>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 block">
              Memuat sesi akun dan modul aktif
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (!userContext) {
    return <LoginScreen />;
  }

  return (
    <WorkspaceProvider>
      <AppShell />
    </WorkspaceProvider>
  );
};
