import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom'
import AccountPage from './features/account/AccountPage'
import StatsPage from './features/stats/StatsPage'
import AddPage from './features/visits/AddPage'
import VisitList from './features/visits/VisitList'
import { startAutoSync } from './lib/db/sync'

// Karte (MapLibre) erst laden, wenn der Tab geöffnet wird
const GroundsPage = lazy(() => import('./features/grounds/GroundsPage'))

const tabs = [
  { to: '/', label: 'Spiele', icon: '📋' },
  { to: '/grounds', label: 'Grounds', icon: '🏟️' },
  { to: '/add', label: 'Erfassen', icon: '➕' },
  { to: '/stats', label: 'Statistik', icon: '📊' },
  { to: '/account', label: 'Konto', icon: '👤' },
]

export default function App() {
  useEffect(() => startAutoSync(), [])

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <div className="mx-auto flex h-full max-w-xl flex-col">
        <main className="flex-1 overflow-y-auto pb-4">
          <Suspense fallback={<p className="p-4 text-neutral-400">Lade …</p>}>
          <Routes>
            <Route path="/" element={<VisitList />} />
            <Route path="/grounds" element={<GroundsPage />} />
            <Route path="/add" element={<AddPage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/account" element={<AccountPage />} />
          </Routes>
          </Suspense>
        </main>
        <nav className="grid grid-cols-5 border-t border-neutral-800 bg-neutral-950 pb-[env(safe-area-inset-bottom)]">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end
              className={({ isActive }) => `flex flex-col items-center py-2 text-xs ${isActive ? 'text-green-500' : 'text-neutral-400'}`}
            >
              <span className="text-xl">{t.icon}</span>
              {t.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </BrowserRouter>
  )
}
