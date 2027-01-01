import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import type { ReactNode, MouseEvent } from 'react';
import { cn } from '../lib/utils';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
  intensity?: number;
  glare?: boolean;
}

/** Interactive 3D tilt card with soft glare. */
export function TiltCard({ children, className, intensity = 10, glare = true }: TiltCardProps) {
  const reduce = useReducedMotion();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const sx = useSpring(rx, { stiffness: 180, damping: 18, mass: 0.6 });
  const sy = useSpring(ry, { stiffness: 180, damping: 18, mass: 0.6 });
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);
  const glareBg = useMotionTemplate`radial-gradient(260px circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.18), rgba(255,255,255,0.04) 28%, transparent 62%)`;

  function onMove(e: MouseEvent<HTMLDivElement>) {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    ry.set((px - 0.5) * intensity * 2);
    rx.set((0.5 - py) * intensity * 2);
    glareX.set(px * 100);
    glareY.set(py * 100);
  }

  function onLeave() {
    rx.set(0);
    ry.set(0);
    glareX.set(50);
    glareY.set(50);
  }

  if (reduce) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={cn('relative [transform-style:preserve-3d]', className)}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{ rotateX: sx, rotateY: sy, transformPerspective: 1100 }}
      whileHover={{ scale: 1.015 }}
      transition={{ scale: { duration: 0.25 } }}
    >
      {glare && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: glareBg }}
        />
      )}
      <div className="relative [transform:translateZ(18px)] [transform-style:preserve-3d]">
        {children}
      </div>
    </motion.div>
  );
}
