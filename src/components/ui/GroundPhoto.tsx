import { useState } from 'react'
import type { GroundKind } from '../../lib/db/schema'

/** Gezeichnetes Stadion als Platzhalter, wenn es (noch) kein Foto gibt. */
function Illustration({ kind }: { kind: GroundKind }) {
  const grass = kind === 'artificial' ? '#3d8b4a' : '#2f6b3a'
  return (
    <svg viewBox="0 0 160 100" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="160" height="100" fill="#e8dcc0" />
      <circle cx="128" cy="22" r="10" fill="#d4a017" opacity=".55" />
      {kind === 'pitch' || kind === 'artificial' ? (
        <>
          <path d="M0 70h160v30H0z" fill={grass} />
          <path d="M18 70v-26M142 70v-26" stroke="#1f1b16" strokeWidth="2" />
          <path d="M14 44h8M138 44h8" stroke="#1f1b16" strokeWidth="2" />
          <path d="M40 70l6-14h22l6 14" fill="#9a8f7d" opacity=".6" />
        </>
      ) : (
        <>
          <path d="M8 74c0-22 32-38 72-38s72 16 72 38z" fill="#9a8f7d" />
          <path d="M20 74c0-15 27-27 60-27s60 12 60 27z" fill="#5b5246" />
          <path d="M8 74h144v26H8z" fill={grass} />
          <path d="M80 74v26M8 87h144" stroke="#f3ead7" strokeOpacity=".5" strokeWidth="1.5" />
          {[28, 56, 104, 132].map((x) => <path key={x} d={`M${x} 46v-16`} stroke="#1f1b16" strokeWidth="2" />)}
          {[28, 56, 104, 132].map((x) => <rect key={`l${x}`} x={x - 4} y="26" width="8" height="5" fill="#fbf6ea" />)}
        </>
      )}
    </svg>
  )
}

/** Stadionbild: eigenes Foto > Wikimedia-Foto > Illustration. Leichter Sepia-Ton für den Retro-Look. */
export function GroundPhoto({ src, kind, className = '', alt = '' }: { src?: string; kind: GroundKind; className?: string; alt?: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  const show = src && failed !== src
  return (
    <div className={`relative overflow-hidden bg-carton ${className}`}>
      {show ? (
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(src)}
          className="h-full w-full object-cover [filter:sepia(.28)_saturate(.9)_contrast(1.05)]" />
      ) : (
        <Illustration kind={kind} />
      )}
      {/* leichte Vignette wie bei alten Fotos */}
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_28px_rgba(31,27,22,.35)]" />
    </div>
  )
}
