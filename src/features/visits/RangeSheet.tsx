import { addDays, startOfDay } from 'date-fns'
import { useState } from 'react'
import { DayPicker, type DateRange as DPRange } from 'react-day-picker'
import { de } from 'react-day-picker/locale'
import { BottomSheet } from '../../components/ui/BottomSheet'
import { FIRST_SEASON, seasonLabel, seasonStart, type DateRange } from '../../lib/ranges'

const MIN_MONTH = new Date(FIRST_SEASON, 6)
const MAX_MONTH = new Date(new Date().getFullYear() + 1, 11)
const LAST_SEASON = seasonStart(new Date())

export function CustomRangeSheet({ open, initial, onClose, onPick }: { open: boolean; initial: DateRange; onClose: () => void; onPick: (r: DateRange) => void }) {
  const [sel, setSel] = useState<DPRange | undefined>({ from: initial.from, to: addDays(initial.to, -1) })
  return (
    <BottomSheet open={open} onClose={onClose} title="Zeitraum">
      <div className="ticket flex justify-center p-2">
        <DayPicker
          mode="range"
          locale={de}
          selected={sel}
          onSelect={setSel}
          captionLayout="dropdown"
          startMonth={MIN_MONTH}
          endMonth={MAX_MONTH}
          defaultMonth={sel?.from ?? initial.from}
          weekStartsOn={1}
        />
      </div>
      <p className="mt-3 text-center font-mono text-xs text-ink-soft">
        Tipp: Monat & Jahr oben antippen, um schnell in alte Saisons zu springen.
      </p>
      <button
        className="btn btn-stamp mt-3 w-full"
        disabled={!sel?.from}
        onClick={() => {
          const from = startOfDay(sel!.from!)
          onPick({ from, to: addDays(startOfDay(sel!.to ?? sel!.from!), 1) })
        }}
      >
        Übernehmen
      </button>
    </BottomSheet>
  )
}

export function SeasonSheet({ open, current, onClose, onPick }: { open: boolean; current?: number; onClose: () => void; onPick: (start: number) => void }) {
  const last = LAST_SEASON
  const seasons = Array.from({ length: last - FIRST_SEASON + 1 }, (_, i) => last - i)
  return (
    <BottomSheet open={open} onClose={onClose} title="Saison">
      <div className="grid grid-cols-3 gap-2">
        {seasons.map((s) => (
          <button key={s} onClick={() => onPick(s)}
            className={`rounded-xl border-2 py-3 font-display text-2xl tracking-wide transition active:scale-95 ${s === current ? 'border-stamp bg-stamp text-paper' : 'border-ink/15 bg-card text-ink'}`}>
            {seasonLabel(s)}
          </button>
        ))}
      </div>
      <p className="mt-3 text-center font-mono text-xs text-ink-soft">1. Liga ab 2003 · 2. Liga ab 2006 · 3. Liga ab 2008 · Pokal ab 2007</p>
    </BottomSheet>
  )
}
