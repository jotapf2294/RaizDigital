import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { cx } from '../lib/cx';

export type ToastTone = 'info' | 'success' | 'error';

interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_CLASSES: Record<ToastTone, string> = {
  info: 'border-rd-primary/30 bg-rd-card text-rd-text',
  success: 'border-rd-green/30 bg-[#07130b] text-green-100',
  error: 'border-rd-danger/30 bg-[#180708] text-red-100'
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(0);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = ++nextId.current;
    setToasts(current => [...current, { id, message, tone }]);
    setTimeout(() => setToasts(current => current.filter(toast => toast.id !== id)), 3800);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-20 z-[60] grid gap-2 md:bottom-4 md:left-auto md:right-4 md:w-80" aria-live="polite" aria-atomic="false">
        {toasts.map(toast => (
          <div key={toast.id} className={cx('pointer-events-auto rounded-xl border px-3 py-2 text-sm shadow-xl shadow-black/30', TONE_CLASSES[toast.tone])}>
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast tem de ser usado dentro de ToastProvider.');
  return value;
}
