import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../lib/utils';

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  hint?: string;
  accent?: string;
  className?: string;
  delay?: number;
}

export function StatCard({ icon: Icon, label, value, hint, accent = '#22d3ee', className, delay = 0 }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16, rotateX: 8 }}
      whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -4, scale: 1.01 }}
      style={{ transformPerspective: 900 }}
      className={cn('glass card-hover group relative overflow-hidden rounded-2xl p-4 sm:p-5', className)}
    >
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-40"
        style={{ background: accent }}
        aria-hidden="true"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-50 sm:text-3xl">{value}</p>
          {hint ? <p className="mt-1.5 text-xs text-slate-400">{hint}</p> : null}
        </div>
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border [transform:translateZ(14px)]"
          style={{
            background: `${accent}18`,
            borderColor: `${accent}30`,
            color: accent,
            boxShadow: `0 0 26px -8px ${accent}`,
          }}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>
    </motion.div>
  );
}
