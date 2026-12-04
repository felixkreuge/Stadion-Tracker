import { animate, useMotionValue, useTransform, motion } from 'motion/react'
import { useEffect } from 'react'

/** Zahl, die beim Erscheinen hochzählt. */
export function StatCounter({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => v.toLocaleString('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }))
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1] })
    return () => c.stop()
  }, [mv, value])
  return <motion.span>{text}</motion.span>
}
