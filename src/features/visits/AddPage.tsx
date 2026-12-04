import { useState } from 'react'
import { PageHeader } from '../../components/ui/PageHeader'
import MatchFinder from './MatchFinder'
import QuickAdd from './QuickAdd'

type Mode = 'pro' | 'manual'

export default function AddPage() {
  const [mode, setMode] = useState<Mode>('pro')
  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHeader kicker="Ticket lösen" title="Spiel erfassen" />
      <div className="mx-4 grid grid-cols-2 gap-1 rounded-xl bg-carton p-1">
        {([['pro', 'Profi bis RL'], ['manual', 'Amateur']] as const).map(([m, label]) => (
          <button key={m} onClick={() => setMode(m)}
            className={`rounded-lg py-2 font-display text-xl tracking-wider transition ${mode === m ? 'bg-card text-ink shadow-ticket' : 'text-ink-soft'}`}>
            {label}
          </button>
        ))}
      </div>
      {mode === 'pro' ? <MatchFinder /> : <QuickAdd />}
    </div>
  )
}
