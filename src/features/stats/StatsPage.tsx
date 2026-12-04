import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { Crest } from '../../components/ui/Crest'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatCounter } from '../../components/ui/StatCounter'
import { Ticket } from '../../components/ui/Ticket'
import { db, visitGroundId } from '../../lib/db/schema'
import { seasonOf } from '../../lib/season'

export default function StatsPage() {
  const s = useLiveQuery(async () => {
    const visits = await db.visits.toArray()
    const ms = await db.matches.bulkGet(visits.map((v) => v.matchId))
    const seen = visits.map((v, i) => ({ v, m: ms[i] })).filter((x) => !!x.m) as { v: (typeof visits)[number]; m: NonNullable<(typeof ms)[number]> }[]
    const grounds = new Set(seen.map(({ v, m }) => visitGroundId(v, m)).filter(Boolean))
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
      matches: seen.length,
      grounds: grounds.size,
      goals,
      avgGoals: seen.length ? goals / seen.length : 0,
      perSeason: [...perSeason.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      topClubs: [...clubs.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 5),
      comps: [...comps.entries()].sort((a, b) => b[1] - a[1]),
      biggest: biggest?.m,
    }
  }, [])

  if (!s) return null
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
