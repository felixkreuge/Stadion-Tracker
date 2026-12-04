import { motion } from 'motion/react'
import type { ReactNode } from 'react'

/** Stempel-Abdruck. `animate` lässt ihn wie aufgedrückt einschlagen. */
export function Stamp({ children, rotate = -8, animate = false, className = '' }: { children: ReactNode; rotate?: number; animate?: boolean; className?: string }) {
  if (!animate) return <span className={`stamp ${className}`} style={{ rotate: `${rotate}deg` }}>{children}</span>
  return (
    <motion.span
      className={`stamp ${className}`}
      initial={{ scale: 2.6, opacity: 0, rotate: rotate - 14 }}
      animate={{ scale: 1, opacity: 1, rotate }}
      transition={{ type: 'spring', stiffness: 520, damping: 18, mass: 0.9, delay: 0.15 }}
    >
      {children}
    </motion.span>
  )
}

/** SVG-Filter für die raue Stempelkante – einmal global einbinden. */
export function StampFilter() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <filter id="stamp-rough">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" result="disp" />
        <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1.15" result="holes" />
        <feComposite in="disp" in2="holes" operator="in" />
      </filter>
    </svg>
  )
}
