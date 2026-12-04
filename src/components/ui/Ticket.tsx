import type { HTMLAttributes, ReactNode } from 'react'

/** Eintrittskarte mit gestanzten Halbkreis-Rändern. `notch` = Höhe der Stanzung (CSS-Wert). */
export function Ticket({ children, className = '', notch, ...rest }: HTMLAttributes<HTMLDivElement> & { children: ReactNode; notch?: string }) {
  return (
    <div className={`ticket ${className}`} style={notch ? ({ '--notch-pos': notch } as React.CSSProperties) : undefined} {...rest}>
      {children}
    </div>
  )
}

export function Perforation({ className = '' }: { className?: string }) {
  return <div className={`perforation mx-4 ${className}`} aria-hidden />
}
