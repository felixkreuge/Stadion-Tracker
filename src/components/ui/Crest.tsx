import { useState } from 'react'

const initials = (name: string) =>
  name.replace(/[0-9.]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['FC', 'SV', 'TSV', 'VfB', 'VfL'].includes(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || name.slice(0, 2).toUpperCase()

/** Vereinswappen mit Initialen-Fallback. */
export function Crest({ name, src, size = 32 }: { name: string; src?: string; size?: number }) {
  const [failed, setFailed] = useState(false)
  const style = { width: size, height: size }
  if (src && !failed) {
    return <img src={src} alt="" loading="lazy" style={style} className="shrink-0 object-contain" onError={() => setFailed(true)} />
  }
  return (
    <span style={{ ...style, fontSize: size * 0.42 }} className="inline-flex shrink-0 items-center justify-center rounded-full border-2 border-ink/20 bg-carton font-display text-ink-soft">
      {initials(name)}
    </span>
  )
}
