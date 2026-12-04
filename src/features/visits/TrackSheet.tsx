import { useLiveQuery } from 'dexie-react-hooks'
import { MapPin, Search, Star } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BottomSheet } from '../../components/ui/BottomSheet'
import { Crest } from '../../components/ui/Crest'
import { Stamp } from '../../components/ui/Stamp'
import { Perforation, Ticket } from '../../components/ui/Ticket'
import { searchGrounds } from '../../lib/db/pull'
import { db, type Ground, type Match } from '../../lib/db/schema'
import { saveVisit } from '../../lib/visits'
import { TravelKmEditor, VisitPhotos } from './VisitExtras'

export function RatingInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Bewertung">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} Sterne`}
          onClick={() => onChange(value === n ? 0 : n)} className="p-1 transition active:scale-90">
          <Star size={28} className={n <= value ? 'fill-gold text-gold' : 'text-ink/20'} />
        </button>
      ))}
    </div>
  )
}

export function MatchTicketHead({ match }: { match: Match }) {
  const d = new Date(match.kickoff)
  return (
    <div className="px-4 pt-4 pb-3">
      <div className="flex justify-between font-mono text-[11px] tracking-[0.15em] text-ink-faint uppercase">
        <span>{match.competition ?? 'Freundschaftsspiel'}</span>
        <span>{d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex flex-col items-center gap-1 text-center">
          <Crest name={match.homeName} src={match.homeLogo} size={44} />
          <span className="text-sm leading-tight font-semibold">{match.homeName}</span>
        </div>
        <div className="font-display text-5xl tracking-wide">
          {match.homeGoals != null ? `${match.homeGoals}:${match.awayGoals}` : 'vs'}
        </div>
        <div className="flex flex-col items-center gap-1 text-center">
          <Crest name={match.awayName} src={match.awayLogo} size={44} />
          <span className="text-sm leading-tight font-semibold">{match.awayName}</span>
        </div>
      </div>
    </div>
  )
}

export function TrackSheet({ match, onClose }: { match: Match | null; onClose: () => void }) {
  return (
    <BottomSheet open={!!match} onClose={onClose} title="Ich war dabei">
      {match && <TrackForm key={match.id} match={match} onClose={onClose} />}
    </BottomSheet>
  )
}

function TrackForm({ match, onClose }: { match: Match; onClose: () => void }) {
  const navigate = useNavigate()
  const [groundId, setGroundId] = useState(match.groundId)
  const ground = useLiveQuery(() => (groundId ? db.grounds.get(groundId) : undefined), [groundId])
  const [changing, setChanging] = useState(false)
  const [term, setTerm] = useState('')
  const [hits, setHits] = useState<Ground[]>([])
  const [notes, setNotes] = useState('')
  const [rating, setRating] = useState(0)
  const [result, setResult] = useState<{ newGround: boolean; visitId: string } | null>(null)
  const inferred = match.groundInferred && groundId === match.groundId

  if (result) {
    return (
      <div className="flex flex-col items-center gap-5 py-6 text-center">
        <div className="relative">
          <Ticket className="w-72 opacity-90"><MatchTicketHead match={match} /></Ticket>
          <div className="absolute inset-0 flex items-center justify-center">
            <Stamp animate rotate={-12} className="bg-paper/85 text-4xl">
              {result.newGround ? <>Neuer<br />Ground</> : <>Entwertet</>}
            </Stamp>
          </div>
        </div>
        <p className="text-ink-soft">{result.newGround ? `${ground?.name ?? 'Neuer Ground'} ist jetzt in deinem Stempelheft.` : 'Wieder ein Spiel mehr in der Sammlung.'}</p>
        <div className="flex w-full flex-col gap-3 text-left">
          <TravelKmEditor visitId={result.visitId} />
          <VisitPhotos visitId={result.visitId} />
        </div>
        <div className="flex w-full gap-2">
          <button className="btn flex-1 bg-card text-ink" onClick={onClose}>Weiter suchen</button>
          <button className="btn btn-stamp flex-1" onClick={() => navigate('/')}>Meine Spiele</button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Ticket notch="72%">
        <MatchTicketHead match={match} />
        <Perforation />
        <div className="flex items-center gap-2 px-4 py-3">
          <MapPin size={18} className="shrink-0 text-stamp" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{ground ? `${inferred ? '~ ' : ''}${ground.name}` : 'Stadion unbekannt'}</div>
            {ground?.city && <div className="text-xs text-ink-soft">{ground.city}</div>}
          </div>
          <button className="btn-ghost text-stamp" onClick={() => setChanging((c) => !c)}>{changing ? 'Fertig' : 'Ändern'}</button>
        </div>
        {inferred && !changing && (
          <p className="px-4 pb-3 text-xs text-ink-soft">~ = heutiges Heimstadion, vermutet. Wurde damals woanders gespielt? Tippe „Ändern“.</p>
        )}
      </Ticket>

      {changing && (
        <div className="flex flex-col gap-2">
          <div className="relative">
            <Search size={18} className="absolute top-3 left-3 text-ink-faint" />
            <input className="input pl-10" autoFocus placeholder="Stadion oder Ort suchen" value={term}
              onChange={async (e) => { setTerm(e.target.value); setHits(await searchGrounds(e.target.value)) }} />
          </div>
          <ul className="max-h-60 divide-y divide-ink/10 overflow-y-auto rounded-xl bg-card">
            {hits.map((g) => (
              <li key={g.id}>
                <button className="w-full px-3 py-2.5 text-left" onClick={() => { setGroundId(g.id); setChanging(false); setTerm(''); setHits([]) }}>
                  <span className="font-medium">{g.name}</span>{g.city && <span className="text-ink-soft">, {g.city}</span>}
                </button>
              </li>
            ))}
            {term.length >= 2 && hits.length === 0 && <li className="px-3 py-2.5 text-sm text-ink-soft">Nichts gefunden – trag das Spiel sonst unter „Amateur“ ein.</li>}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <span className="label">Bewertung</span>
        <RatingInput value={rating} onChange={setRating} />
      </div>
      <textarea className="input" rows={3} placeholder="Notizen: Stimmung, Bratwurst, Bierpreis …" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <button className="btn btn-stamp w-full" onClick={async () => setResult(await saveVisit(match, { groundId, notes, rating }))}>
        Ticket abstempeln
      </button>
    </div>
  )
}
