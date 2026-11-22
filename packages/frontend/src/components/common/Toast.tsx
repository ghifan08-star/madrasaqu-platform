// ========================================================================
// Toast Notification System
// Lightweight, accessible, event-driven floating toast notifications
// ========================================================================

import React, { useState, useEffect } from 'react';
import { Sparkles, CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'info' | 'success' | 'warning' | 'error' | 'demo';

export interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
  duration: number;
}

const TOAST_EVENT = 'madrasaqu:toast';

export function showToast(message: string, type: ToastType = 'demo', duration: number = 4000) {
  if (typeof window === 'undefined') return;
  const event = new CustomEvent(TOAST_EVENT, {
    detail: {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      message,
      type,
      duration,
    },
  });
  window.dispatchEvent(event);
}

export const ToastContainer: React.FC = () => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const handleAddToast = (event: Event) => {
      const customEvent = event as CustomEvent<ToastMessage>;
      if (!customEvent.detail) return;
      const newToast = customEvent.detail;

      setToasts(prev => [...prev, newToast]);

      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== newToast.id));
      }, newToast.duration);
    };

    window.addEventListener(TOAST_EVENT, handleAddToast);
    return () => window.removeEventListener(TOAST_EVENT, handleAddToast);
  }, []);

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map(toast => {
        const isDemo = toast.type === 'demo';
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';
        const isWarning = toast.type === 'warning';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl shadow-theme-lg border backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 ${
              isDemo
                ? 'bg-blue-900/95 text-white border-blue-700/80 shadow-blue-900/30'
                : isSuccess
                ? 'bg-emerald-900/95 text-white border-emerald-700/80 shadow-emerald-900/30'
                : isError
                ? 'bg-rose-900/95 text-white border-rose-700/80 shadow-rose-900/30'
                : isWarning
                ? 'bg-amber-900/95 text-white border-amber-700/80 shadow-amber-900/30'
                : 'bg-slate-900/95 text-white border-slate-700/80 shadow-slate-900/30'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {isDemo ? (
                <div className="p-1 rounded-lg bg-blue-500/20 text-blue-300">
                  <Sparkles className="w-4 h-4" />
                </div>
              ) : isSuccess ? (
                <div className="p-1 rounded-lg bg-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              ) : isError ? (
                <div className="p-1 rounded-lg bg-rose-500/20 text-rose-300">
                  <AlertCircle className="w-4 h-4" />
                </div>
              ) : (
                <div className="p-1 rounded-lg bg-slate-500/20 text-slate-300">
                  <Info className="w-4 h-4" />
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 pr-1">
              <p className="text-xs font-medium leading-relaxed">
                {toast.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="shrink-0 p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
