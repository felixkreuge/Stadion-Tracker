import { useState } from 'react'
import ProMatchPicker from './ProMatchPicker'
import QuickAdd from './QuickAdd'

type Mode = 'pro' | 'manual'

export default function AddPage() {
  const [mode, setMode] = useState<Mode>('pro')
  const tab = (m: Mode, label: string) => (
    <button
      className={`flex-1 rounded-lg py-2 text-sm font-semibold ${mode === m ? 'bg-green-700 text-white' : 'text-neutral-400'}`}
      onClick={() => setMode(m)}
    >
      {label}
    </button>
  )
  return (
    <div className="flex flex-col gap-4 p-4">
      <h1 className="text-xl font-bold">Spiel erfassen</h1>
      <div className="flex gap-1 rounded-xl border border-neutral-800 bg-neutral-900 p-1">
        {tab('pro', 'Profi bis Regionalliga')}
        {tab('manual', 'Amateur / manuell')}
      </div>
      {mode === 'pro' ? <ProMatchPicker /> : <QuickAdd />}
    </div>
  )
}
