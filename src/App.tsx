import { BarChart3, ListOrdered, MapPinned, Plus, Users } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom'
import { StampFilter } from './components/ui/Stamp'
import AccountPage from './features/account/AccountPage'
import StatsPage from './features/stats/StatsPage'
import AddPage from './features/visits/AddPage'
import VisitList from './features/visits/VisitList'
import { syncNow } from './lib/auth'
import { startAutoSync } from './lib/db/sync'
import { supabase } from './lib/supabase/client'

// Karte (MapLibre) erst laden, wenn der Tab geöffnet wird
const GroundsPage = lazy(() => import('./features/grounds/GroundsPage'))
const GroundDetail = lazy(() => import('./features/grounds/GroundDetail'))
const FanClubPage = lazy(() => import('./features/fanclub/FanClubPage'))
const FanClubJoin = lazy(() => import('./features/fanclub/FanClubPage').then((m) => ({ default: m.JoinPage })))
const FanClubDetail = lazy(() => import('./features/fanclub/FanClubDetail'))

const tabs = [
  { to: '/', label: 'Spiele', Icon: ListOrdered },
  { to: '/grounds', label: 'Grounds', Icon: MapPinned },
  { to: '/add', label: 'Erfassen', Icon: Plus, main: true },
  { to: '/stats', label: 'Statistik', Icon: BarChart3 },
  { to: '/fanclub', label: 'Fanclub', Icon: Users },
]

export default function App() {
  useEffect(() => {
    startAutoSync()
    // Beim Start Besuche/Favoriten anderer Geräte holen
    supabase?.auth.getSession().then(({ data }) => { if (data.session) void syncNow() })
  }, [])

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <StampFilter />
      <div className="mx-auto flex h-full max-w-xl flex-col">
        <main className="flex-1 overflow-y-auto">
          <Suspense fallback={<p className="p-6 font-mono text-sm text-ink-faint">Lade …</p>}>
            <Routes>
              <Route path="/" element={<VisitList />} />
              <Route path="/grounds" element={<GroundsPage />} />
              <Route path="/add" element={<AddPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/grounds/:id" element={<GroundDetail />} />
              <Route path="/fanclub" element={<FanClubPage />} />
              <Route path="/fanclub/beitreten/:code" element={<FanClubJoin />} />
              <Route path="/fanclub/:id" element={<FanClubDetail />} />
              <Route path="/account" element={<AccountPage />} />
            </Routes>
          </Suspense>
        </main>
        <nav className="relative border-t-2 border-dashed border-ink/15 bg-card pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-5">
            {tabs.map(({ to, label, Icon, main }) => (
              <NavLink key={to} to={to} end={to === '/'}
                className={({ isActive }) => `flex flex-col items-center gap-0.5 pt-2 pb-1.5 font-mono text-[10px] tracking-wider uppercase transition ${isActive ? 'text-stamp' : 'text-ink-faint'}`}>
                {({ isActive }) => main ? (
                  <>
                    <span className={`-mt-7 flex h-14 w-14 items-center justify-center rounded-full border-4 border-paper shadow-ticket transition active:scale-90 ${isActive ? 'bg-stamp-dark' : 'bg-stamp'} text-paper`}>
                      <Icon size={28} strokeWidth={2.6} />
                    </span>
                    {label}
                  </>
                ) : (
                  <>
                    <Icon size={22} strokeWidth={isActive ? 2.4 : 1.8} />
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </BrowserRouter>
  )
}
