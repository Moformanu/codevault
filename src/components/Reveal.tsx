import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

interface RevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  x?: number;
  scale?: number;
  rotateX?: number;
  rotateY?: number;
  blur?: boolean;
  once?: boolean;
  amount?: number;
}

/** Scroll-driven reveal — transform + opacity only for 60fps GPU compositing. */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 24,
  x = 0,
  scale = 0.98,
  rotateX = 0,
  rotateY = 0,
  once = true,
  amount = 0.15,
}: RevealProps) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, x, scale, rotateX, rotateY }}
      whileInView={{ opacity: 1, y: 0, x: 0, scale: 1, rotateX: 0, rotateY: 0 }}
      viewport={{ once, amount, margin: '0px 0px -40px 0px' }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      style={{ transformPerspective: 1200 }}
    >
      {children}
    </motion.div>
  );
}
