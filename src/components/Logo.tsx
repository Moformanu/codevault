import { Code2 } from 'lucide-react';
import { cn } from '../lib/utils';

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 via-sky-500 to-violet-500 shadow-[0_10px_30px_-8px_rgba(34,211,238,0.65)]">
        <div className="absolute inset-[1.5px] rounded-[13px] bg-ink-950/80" />
        <Code2 className="relative h-5 w-5 text-cyan-300" aria-hidden="true" />
      </div>
      {!compact ? (
        <div className="leading-none">
          <div className="text-[17px] font-extrabold tracking-tight text-slate-50">
            Code<span className="text-gradient">Vault</span>
          </div>
          <div className="mt-1 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-500">
            Engineering Trivia
          </div>
        </div>
      ) : null}
    </div>
  );
}
