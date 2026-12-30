import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, Trophy, X, XCircle, Zap } from 'lucide-react';
import { useUIStore, type ToastVariant } from '../store/uiStore';

const VARIANT_STYLES: Record<
  ToastVariant,
  { icon: typeof Info; ring: string; iconColor: string; glow: string }
> = {
  success: {
    icon: CheckCircle2,
    ring: 'border-emerald-400/30',
    iconColor: 'text-emerald-300',
    glow: 'shadow-[0_18px_50px_-18px_rgba(52,211,153,0.55)]',
  },
  error: {
    icon: XCircle,
    ring: 'border-rose-400/30',
    iconColor: 'text-rose-300',
    glow: 'shadow-[0_18px_50px_-18px_rgba(251,113,133,0.5)]',
  },
  info: {
    icon: Info,
    ring: 'border-sky-400/30',
    iconColor: 'text-sky-300',
    glow: 'shadow-[0_18px_50px_-18px_rgba(56,189,248,0.5)]',
  },
  achievement: {
    icon: Trophy,
    ring: 'border-amber-400/35',
    iconColor: 'text-amber-300',
    glow: 'shadow-[0_18px_55px_-16px_rgba(251,191,36,0.55)]',
  },
  xp: {
    icon: Zap,
    ring: 'border-cyan-400/30',
    iconColor: 'text-cyan-300',
    glow: 'shadow-[0_18px_50px_-18px_rgba(34,211,238,0.55)]',
  },
};

export function Toaster() {
  const toasts = useUIStore((state) => state.toasts);
  const dismissToast = useUIStore((state) => state.dismissToast);

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[120] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2.5"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const style = VARIANT_STYLES[toast.variant];
          const Icon = style.icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className={`glass-strong pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 ${style.ring} ${style.glow}`}
              role="status"
            >
              <div className={`mt-0.5 shrink-0 ${style.iconColor}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-100">{toast.title}</p>
                {toast.message ? (
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{toast.message}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-lg p-1 text-slate-500 transition-colors hover:bg-white/5 hover:text-slate-200"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
