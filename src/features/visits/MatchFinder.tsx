import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarRange, ChevronDown, Search, Star, WifiOff } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Chip } from '../../components/ui/Chip'
import { Ticket } from '../../components/ui/Ticket'
import { matchesInRange } from '../../lib/db/pull'
import { db, type Match } from '../../lib/db/schema'
import { useFavorites } from '../../lib/favorites'
import { presetRange, rangeLabel, seasonLabel, seasonRange, seasonStart, FIRST_SEASON, type DateRange, type RangePreset } from '../../lib/ranges'
import { MatchRow } from './MatchRow'
import { CustomRangeSheet, SeasonSheet } from './RangeSheet'
import { TrackSheet } from './TrackSheet'

type Preset = RangePreset | 'all'
const ALL: DateRange = { from: new Date(FIRST_SEASON, 6, 1), to: new Date(new Date().getFullYear() + 2, 0, 1) }
const PAGE_ROWS = 150
const CURRENT_SEASON = seasonStart(new Date())

const dayLabel = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const dayKey = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` }

export default function MatchFinder() {
  const favs = useFavorites()
  const [preset, setPreset] = useState<Preset>('weekend')
  const [range, setRange] = useState<DateRange>(() => presetRange('weekend'))
  const [season, setSeason] = useState<number>()
  const [sheet, setSheet] = useState<'custom' | 'season' | null>(null)
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [onlyFavs, setOnlyFavs] = useState(false)
  const [league, setLeague] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE_ROWS)
  const [picked, setPicked] = useState<Match | null>(null)
  const [loaded, setLoaded] = useState<{ key: string; matches: Match[]; truncated: boolean; offline: boolean } | null>(null)

  const visited = useLiveQuery(async () => new Set((await db.visits.toArray()).map((v) => v.matchId)), []) ?? new Set<string>()

  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 300); return () => clearTimeout(t) }, [search])

  const favList = useMemo(() => [...favs].sort(), [favs])
  const needsFilter = preset === 'all' && debounced.length < 3 && !onlyFavs
  const queryKey = JSON.stringify([range.from, range.to, debounced.length >= 3 ? debounced : '', onlyFavs ? favList : null])
  const result = loaded?.key === queryKey ? loaded : null

  useEffect(() => {
    if (needsFilter || (onlyFavs && favList.length === 0)) return
    let active = true
    matchesInRange({ from: range.from, to: range.to, search: debounced, clubs: onlyFavs ? favList : undefined })
      .then((r) => active && setLoaded({ key: queryKey, ...r }))
    return () => { active = false }
  }, [queryKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const leagues = useMemo(() => [...new Set((result?.matches ?? []).map((m) => m.competition ?? 'Sonstige'))].sort(), [result])
  const filtered = useMemo(
    () => (result?.matches ?? []).filter((m) => !league || (m.competition ?? 'Sonstige') === league),
    [result, league],
  )
  const groups = useMemo(() => {
    const out: { day: string; label: string; comps: { comp: string; matches: Match[] }[] }[] = []
    for (const m of filtered.slice(0, shown)) {
      const k = dayKey(m.kickoff)
      let g = out[out.length - 1]
      if (!g || g.day !== k) { g = { day: k, label: dayLabel(m.kickoff), comps: [] }; out.push(g) }
      const comp = m.competition ?? 'Sonstige'
      let c = g.comps.find((x) => x.comp === comp)
      if (!c) { c = { comp, matches: [] }; g.comps.push(c) }
      c.matches.push(m)
    }
    out.forEach((g) => g.comps.forEach((c) => c.matches.sort((a, b) => a.kickoff.localeCompare(b.kickoff))))
    // Kurze Zeiträume chronologisch (Fr → So), lange/Historie: neueste zuerst
    return range.to.getTime() - range.from.getTime() <= 32 * 864e5 ? out.reverse() : out
  }, [filtered, shown, range])

  function choose(p: Preset, r?: DateRange) {
    setPreset(p)
    setLeague(null)
    setShown(PAGE_ROWS)
    if (r) setRange(r)
  }

  function onSearch(v: string) {
    setSearch(v)
    // Vereinssuche ohne Zeitraum-Wahl → über alle Jahre
    if (v.trim().length >= 3 && (preset === 'today' || preset === 'weekend')) choose('all', ALL)
  }

  const presets: [Preset, string][] = [['today', 'Heute'], ['weekend', 'Wochenende'], ['last7', 'Letzte 7 Tage'], ['month', 'Dieser Monat']]

  return (
    <div className="flex flex-col gap-3">
      <div className="relative px-4">
        <Search size={18} className="absolute top-3 left-7 text-ink-faint" />
        <input className="input pl-10" placeholder="Verein suchen, z. B. Schalke" value={search} onChange={(e) => onSearch(e.target.value)} />
      </div>

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4">
        <Chip active={onlyFavs} onClick={() => { setOnlyFavs((f) => !f); setShown(PAGE_ROWS) }}>
          <Star size={14} className={onlyFavs ? 'fill-gold text-gold' : ''} /> Favoriten
        </Chip>
        {presets.map(([p, label]) => (
          <Chip key={p} active={preset === p} onClick={() => choose(p, presetRange(p as Exclude<RangePreset, 'custom' | 'season'>))}>{label}</Chip>
        ))}
        <Chip active={preset === 'season'} onClick={() => setSheet('season')}>
          {preset === 'season' && season != null ? seasonLabel(season) : 'Saison'} <ChevronDown size={14} />
        </Chip>
        <Chip active={preset === 'custom'} onClick={() => setSheet('custom')}><CalendarRange size={14} /> Zeitraum</Chip>
        <Chip active={preset === 'all'} onClick={() => choose('all', ALL)}>Alle Jahre</Chip>
      </div>

      <div className="flex items-center justify-between px-4">
        <span className="font-mono text-xs tracking-wider text-ink-soft uppercase">
          {preset === 'all' ? 'Alle Jahre seit 2003' : rangeLabel(range)}
        </span>
        {result && !needsFilter && <span className="font-mono text-xs text-ink-faint">{filtered.length}{result.truncated ? '+' : ''} Spiele</span>}
      </div>

      {leagues.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4">
          <Chip active={!league} onClick={() => setLeague(null)}>Alle Ligen</Chip>
          {leagues.map((l) => <Chip key={l} active={league === l} onClick={() => setLeague(l)}>{l}</Chip>)}
        </div>
      )}

      <div className="flex flex-col gap-4 px-4">
        {needsFilter && <Hint>Für „Alle Jahre“ bitte einen Verein suchen oder Favoriten einschalten.</Hint>}
        {onlyFavs && favList.length === 0 && <Hint>Noch keine Favoriten. Tippe auf den ☆ neben einem Verein.</Hint>}
        {!needsFilter && !(onlyFavs && favList.length === 0) && !result && <Hint>Lade Spiele …</Hint>}
        {result?.offline && <Hint><WifiOff size={16} className="inline" /> Offline – zeige nur bereits geladene Spiele.</Hint>}
        {result && !needsFilter && filtered.length === 0 && (
          <Hint>Keine Spiele gefunden. Fehlt eins? Unter „Amateur“ selbst eintragen.</Hint>
        )}
        {groups.map((g) => (
          <section key={g.day} className="flex flex-col gap-2">
            <h3 className="sticky top-0 z-10 -mx-4 bg-paper/90 px-4 py-1 font-mono text-xs font-semibold tracking-[0.15em] text-ink-soft uppercase backdrop-blur">{g.label}</h3>
            {g.comps.map((c) => (
              <Ticket key={c.comp} className="overflow-hidden" notch="22px">
                <div className="border-b-2 border-dashed border-ink/10 px-3 py-1.5 font-display text-lg tracking-wider text-pitch">{c.comp}</div>
                <div className="divide-y divide-ink/5">
                  {c.matches.map((m) => (
                    <MatchRow key={m.id} match={m} favs={favs} visited={visited.has(m.id)} onPick={() => setPicked(m)} />
                  ))}
                </div>
              </Ticket>
            ))}
          </section>
        ))}
        {filtered.length > shown && (
          <button className="btn bg-card text-ink" onClick={() => setShown((s) => s + PAGE_ROWS)}>Mehr anzeigen ({filtered.length - shown})</button>
        )}
      </div>

      <CustomRangeSheet open={sheet === 'custom'} initial={range} onClose={() => setSheet(null)}
        onPick={(r) => { choose('custom', r); setSheet(null) }} />
      <SeasonSheet open={sheet === 'season'} current={season ?? CURRENT_SEASON} onClose={() => setSheet(null)}
        onPick={(s) => { setSeason(s); choose('season', seasonRange(s)); setSheet(null) }} />
      <TrackSheet match={picked} onClose={() => setPicked(null)} />
    </div>
  )
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border-2 border-dashed border-ink/15 px-4 py-5 text-center text-sm text-ink-soft">{children}</p>
}
