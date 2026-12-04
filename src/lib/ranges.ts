import { addDays, endOfMonth, format, startOfDay, startOfMonth, subDays } from 'date-fns'
import { de } from 'date-fns/locale'

export interface DateRange { from: Date; to: Date } // to = exklusiv

export type RangePreset = 'today' | 'weekend' | 'last7' | 'month' | 'season' | 'custom'

/** Aktuelles bzw. letztes Wochenende (Fr–So); unter der Woche: das kommende. */
function weekend(now: Date): DateRange {
  const d = now.getDay() // 0 So … 6 Sa
  const offsetToFri = d === 0 ? -2 : d === 6 ? -1 : 5 - d
  const fri = startOfDay(addDays(now, offsetToFri))
  return { from: fri, to: addDays(fri, 3) }
}

export const seasonStart = (now: Date) => (now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1)

export function seasonRange(start: number): DateRange {
  return { from: new Date(start, 6, 1), to: new Date(start + 1, 6, 1) }
}

export function presetRange(p: Exclude<RangePreset, 'custom' | 'season'>, now = new Date()): DateRange {
  switch (p) {
    case 'today': return { from: startOfDay(now), to: addDays(startOfDay(now), 1) }
    case 'weekend': return weekend(now)
    case 'last7': return { from: startOfDay(subDays(now, 6)), to: addDays(startOfDay(now), 1) }
    case 'month': return { from: startOfMonth(now), to: startOfMonth(addDays(endOfMonth(now), 1)) }
  }
}

export const seasonLabel = (start: number) => `${start}/${String((start + 1) % 100).padStart(2, '0')}`

export function rangeLabel(r: DateRange): string {
  const last = new Date(r.to.getTime() - 1)
  const same = format(r.from, 'yyyyMMdd') === format(last, 'yyyyMMdd')
  if (same) return format(r.from, 'EEE d. MMM yyyy', { locale: de })
  const sameYear = r.from.getFullYear() === last.getFullYear()
  return `${format(r.from, sameYear ? 'd. MMM' : 'd. MMM yy', { locale: de })} – ${format(last, 'd. MMM yy', { locale: de })}`
}

/** Erste Saison mit Daten (OpenLigaDB-Historie). */
export const FIRST_SEASON = 2003
