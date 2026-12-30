import { cn } from '../lib/utils';

export function ProgressBar({
  value,
  color = '#22d3ee',
  className,
  trackClassName,
  height = 'h-2',
  glow = true,
}: {
  value: number;
  color?: string;
  className?: string;
  trackClassName?: string;
  height?: string;
  glow?: boolean;
}) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn('w-full overflow-hidden rounded-full bg-slate-800/70', height, trackClassName, className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safe)}
    >
      <div
        className="h-full rounded-full transition-[width] duration-700 ease-out"
        style={{
          width: `${safe}%`,
          background: `linear-gradient(90deg, ${color}99, ${color})`,
          boxShadow: glow ? `0 0 18px ${color}66` : undefined,
        }}
      />
    </div>
  );
}
