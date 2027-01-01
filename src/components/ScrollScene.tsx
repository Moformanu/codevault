import { motion, useScroll, useTransform } from 'framer-motion';
import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

interface ScrollSceneProps {
  children: ReactNode;
  className?: string;
  /** How much vertical parallax movement (px) */
  y?: number;
  /** Slight 3D tilt on scroll */
  tilt?: number;
  scaleFrom?: number;
}

/**
 * Scroll-driven wrapper: parallax + subtle 3D tilt/scale as the section moves through viewport.
 */
export function ScrollScene({ children, className, y = 30, tilt = 4, scaleFrom = 0.985 }: ScrollSceneProps) {
  // Use global scroll progress as a simple driver (works nicely with section order)
  // and also local-ish feel via whileInView in Reveal; this adds continuous motion.
  const { scrollYProgress } = useScroll();
  const py = useTransform(scrollYProgress, [0, 1], [0, -y]);
  const rx = useTransform(scrollYProgress, [0, 0.5, 1], [tilt, 0, -tilt * 0.5]);
  const scale = useTransform(scrollYProgress, [0, 0.2, 1], [scaleFrom, 1, 1]);

  return (
    <motion.div
      className={cn('will-change-transform [transform-style:preserve-3d]', className)}
      style={{ y: py, rotateX: rx, scale, transformPerspective: 1200 }}
    >
      {children}
    </motion.div>
  );
}
