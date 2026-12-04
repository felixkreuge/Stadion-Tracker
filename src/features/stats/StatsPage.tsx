import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { Crest } from '../../components/ui/Crest'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCounter } from '../../components/ui/StatCounter'
import { Ticket } from '../../components/ui/Ticket'
import { db, visitGroundId } from '../../lib/db/schema'
import { formatKm, useHome } from '../../lib/home'
import { seasonOf } from '../../lib/season'
import { Link } from 'react-router-dom'
import { MoveRight, Train } from 'lucide-react'

export default function StatsPage() {
  const s = useLiveQuery(async () => {
    const visits = await db.visits.toArray()
    const ms = await db.matches.bulkGet(visits.map((v) => v.matchId))
    const seen = visits.map((v, i) => ({ v, m: ms[i] })).filter((x) => !!x.m) as { v: (typeof visits)[number]; m: NonNullable<(typeof ms)[number]> }[]
    const grounds = new Set(seen.map(({ v, m }) => visitGroundId(v, m)).filter(Boolean))
    const groundNames = new Map((await db.grounds.bulkGet([...grounds] as string[])).filter((g) => !!g).map((g) => [g!.id, g!.name]))
    const goals = seen.reduce((sum, { m }) => sum + (m.homeGoals ?? 0) + (m.awayGoals ?? 0), 0)
    const perSeason = new Map<string, number>()
    const clubs = new Map<string, { n: number; logo?: string }>()
    const comps = new Map<string, number>()
    for (const { m } of seen) {
      perSeason.set(seasonOf(m.kickoff), (perSeason.get(seasonOf(m.kickoff)) ?? 0) + 1)
      for (const [name, logo] of [[m.homeName, m.homeLogo], [m.awayName, m.awayLogo]] as const) {
        const c = clubs.get(name) ?? { n: 0, logo }
        c.n++
        c.logo ??= logo
        clubs.set(name, c)
      }
      comps.set(m.competition ?? 'Sonstige', (comps.get(m.competition ?? 'Sonstige') ?? 0) + 1)
    }
    const biggest = seen.reduce<typeof seen[number] | null>((best, x) => {
      const t = (x.m.homeGoals ?? 0) + (x.m.awayGoals ?? 0)
      return !best || t > (best.m.homeGoals ?? 0) + (best.m.awayGoals ?? 0) ? x : best
    }, null)
    return {
      groundNames,
      matches: seen.length,
      grounds: grounds.size,
      goals,
      avgGoals: seen.length ? goals / seen.length : 0,
      perSeason: [...perSeason.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      topClubs: [...clubs.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 5),
      comps: [...comps.entries()].sort((a, b) => b[1] - a[1]),
      biggest: biggest?.m,
      travel: (() => {
        const trips = seen.filter(({ v }) => v.travelKm != null).map(({ v, m }) => ({ km: v.travelKm!, m, gid: visitGroundId(v, m) }))
        const total = trips.reduce((a, t) => a + t.km, 0)
        const perSeason = new Map<string, number>()
        trips.forEach((t) => perSeason.set(seasonOf(t.m.kickoff), (perSeason.get(seasonOf(t.m.kickoff)) ?? 0) + t.km))
        const farthest = trips.reduce<(typeof trips)[number] | null>((b, t) => (!b || t.km > b.km ? t : b), null)
        return { total, count: trips.length, missing: seen.length - trips.length, farthest, perSeason: [...perSeason.entries()].sort((a, b) => a[0].localeCompare(b[0])) }
      })(),
    }
  }, [])

  if (!s) return null
  const groundName = (id?: string) => (id ? s.groundNames.get(id) : undefined)
  const maxSeason = Math.max(1, ...s.perSeason.map(([, n]) => n))

  return (
    <div className="flex flex-col gap-4 pb-6">
      <PageHeader kicker="Anzeigetafel" title="Statistik" />
      <div className="grid grid-cols-2 gap-3 px-4">
        {([['Spiele', s.matches, 0, 'text-ink'], ['Grounds', s.grounds, 0, 'text-stamp'], ['Tore gesehen', s.goals, 0, 'text-pitch'], ['Tore / Spiel', s.avgGoals, 2, 'text-ink']] as const).map(([label, value, dec, color]) => (
          <Ticket key={label} className="p-4" notch="70%">
            <div className={`font-display text-6xl leading-none ${color}`}><StatCounter value={value} decimals={dec} /></div>
            <div className="label mt-2">{label}</div>
          </Ticket>
        ))}
      </div>

      <Section title="Spiele pro Saison">
        {s.perSeason.length === 0 && <Empty />}
        <div className="flex h-40 items-end justify-center gap-1.5">
          {s.perSeason.map(([season, n], i) => (
            <div key={season} className="flex h-full max-w-12 min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="font-mono text-[10px] text-ink-soft">{n}</span>
              <motion.div className="w-full rounded-t-md bg-pitch" initial={{ height: 0 }} animate={{ height: `${(n / maxSeason) * 100}%` }}
                transition={{ delay: i * 0.05, type: 'spring', stiffness: 120, damping: 18 }} />
              <span className="font-mono text-[9px] whitespace-nowrap text-ink-faint">{season.slice(2)}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Am häufigsten gesehen">
        {s.topClubs.length === 0 && <Empty />}
        <ol className="flex flex-col gap-2">
          {s.topClubs.map(([name, c], i) => (
            <li key={name} className="flex items-center gap-3">
              <span className="w-5 font-display text-2xl text-ink-faint">{i + 1}</span>
              <Crest name={name} src={c.logo} size={28} />
              <span className="flex-1 truncate font-semibold">{name}</span>
              <span className="font-display text-2xl">{c.n}×</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Wettbewerbe">
        {s.comps.length === 0 && <Empty />}
        <div className="flex flex-col gap-2">
          {s.comps.map(([name, n]) => (
            <div key={name} className="flex flex-col gap-1">
              <div className="flex justify-between text-sm"><span>{name}</span><span className="font-mono">{n}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-carton">
                <motion.div className="h-full rounded-full bg-stamp" initial={{ width: 0 }} animate={{ width: `${(n / s.matches) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Section>

      <TravelTicket travel={s.travel} farthestGround={groundName(s.travel.farthest?.gid)} />

      {s.biggest && (
        <Section title="Torreichstes Spiel">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate">{s.biggest.homeName} – {s.biggest.awayName}</span>
            <span className="font-display text-3xl text-stamp">{s.biggest.homeGoals ?? 0}:{s.biggest.awayGoals ?? 0}</span>
          </div>
        </Section>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="px-4">
      <Ticket className="p-4" notch="28px">
        <h2 className="mb-3 text-2xl">{title}</h2>
        {children}
      </Ticket>
    </section>
  )
}

const Empty = () => <p className="text-sm text-ink-soft">Noch keine Daten.</p>

const EARTH_KM = 40_075
const MOON_KM = 384_400

type Travel = { total: number; count: number; missing: number; farthest: { km: number; m: { homeName: string; awayName: string; kickoff: string } } | null; perSeason: [string, number][] }

/** Reise-Statistik im Look einer Bahn-Fahrkarte. */
function TravelTicket({ travel, farthestGround }: { travel: Travel; farthestGround?: string }) {
  const home = useHome()
  const max = Math.max(1, ...travel.perSeason.map(([, k]) => k))
  const compare = travel.total >= MOON_KM ? `${(travel.total / MOON_KM).toLocaleString('de-DE', { maximumFractionDigits: 2 })}× bis zum Mond`
    : `${(travel.total / EARTH_KM).toLocaleString('de-DE', { maximumFractionDigits: 2 })}× um die Erde`
  return (
    <section className="px-4">
      <Ticket className="overflow-hidden" notch="96px">
        <div className="flex items-center justify-between bg-pitch px-4 py-2 text-paper">
          <span className="flex items-center gap-2 font-display text-2xl tracking-wider"><Train size={20} /> Fahrkarte</span>
          <span className="font-mono text-[10px] tracking-[0.2em] opacity-80">HIN &amp; ZURÜCK · 2. KL.</span>
        </div>
        {!home ? (
          <div className="p-4 text-sm text-ink-soft">
            Setz deinen Heimatort im <Link to="/account" className="font-semibold text-stamp">Konto</Link>, dann zählt die App deine Reisekilometer.
          </div>
        ) : (
          <div className="flex flex-col gap-3 p-4">
            <div className="flex items-end justify-between">
              <div>
                <div className="font-display text-6xl leading-none text-pitch"><StatCounter value={Math.round(travel.total)} /></div>
                <div className="label mt-1">km gefahren · {compare}</div>
              </div>
              <div className="text-right">
                <div className="font-display text-3xl leading-none">{travel.count ? formatKm(travel.total / travel.count) : '–'}</div>
                <div className="label mt-1">Ø je Spiel</div>
              </div>
            </div>
            {travel.farthest && (
              <div className="rounded-xl border-2 border-dashed border-ink/15 p-3">
                <div className="label">Weiteste Fahrt</div>
                <div className="mt-1 flex items-center gap-2 font-display text-2xl leading-none">
                  {home.label || 'Zuhause'} <MoveRight size={18} className="text-stamp" /> <span className="truncate">{farthestGround ?? '?'}</span>
                </div>
                <div className="mt-1 font-mono text-xs text-ink-soft">
                  {formatKm(travel.farthest.km)} · {travel.farthest.m.homeName} – {travel.farthest.m.awayName}, {new Date(travel.farthest.m.kickoff).getFullYear()}
                </div>
              </div>
            )}
            {travel.perSeason.length > 0 && (
              <div className="flex h-28 items-end justify-center gap-1.5">
                {travel.perSeason.map(([season, k], i) => (
                  <div key={season} className="flex h-full max-w-12 min-w-0 flex-1 flex-col items-center justify-end gap-1">
                    <span className="font-mono text-[9px] text-ink-soft">{Math.round(k / 100) / 10}k</span>
                    <motion.div className="w-full rounded-t-md bg-stamp" initial={{ height: 0 }} animate={{ height: `${(k / max) * 100}%` }}
                      transition={{ delay: i * 0.05, type: 'spring', stiffness: 120, damping: 18 }} />
                    <span className="font-mono text-[9px] whitespace-nowrap text-ink-faint">{season.slice(2)}</span>
                  </div>
                ))}
              </div>
            )}
            {travel.missing > 0 && <p className="font-mono text-[11px] text-ink-faint">{travel.missing} Spiel{travel.missing > 1 ? 'e' : ''} ohne km (Stadion ohne genaue Lage).</p>}
          </div>
        )}
      </Ticket>
    </section>
  )
}
