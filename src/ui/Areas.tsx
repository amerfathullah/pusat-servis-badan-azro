import type { ReactNode } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router'
import type { DataLayer, Settings } from '../data/data-layer.ts'
import { CalendarIcon, MoreIcon, PeopleIcon, WalletIcon } from './icons.tsx'
import { useToday } from './useToday.ts'

const TABS = [
  { path: '/hari-ini', label: 'Hari Ini', Icon: CalendarIcon },
  { path: '/pelanggan', label: 'Pelanggan', Icon: PeopleIcon },
  { path: '/kewangan', label: 'Kewangan', Icon: WalletIcon },
  { path: '/lagi', label: 'Lagi', Icon: MoreIcon },
]

export function Areas({ data, settings, onSignOut }: { data: DataLayer; settings: Settings; onSignOut: () => void }) {
  return (
    <div className="shell">
      <header className="nav-bar">
        <img src="/ikon/ikon-192.png" alt="" width="40" height="40" />
        <span>Azro</span>
      </header>
      {/* One set of tabs: the stylesheet puts it at the bottom on a phone and at the top from 768px. */}
      <nav className="tabs" aria-label="Menu utama">
        {TABS.map(({ path, label, Icon }) => (
          <NavLink key={path} to={path} className="tab">
            <Icon />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="content">
        <Routes>
          <Route path="/hari-ini" element={<HariIni data={data} />} />
          <Route path="/pelanggan" element={<Area title="Pelanggan">Belum ada Pelanggan.</Area>} />
          <Route
            path="/kewangan"
            element={<Area title="Kewangan">Belum ada Wang Masuk atau Wang Keluar.</Area>}
          />
          <Route path="/lagi" element={<Lagi settings={settings} onSignOut={onSignOut} />} />
          <Route path="*" element={<Navigate to="/hari-ini" replace />} />
        </Routes>
      </main>
    </div>
  )
}

function Area({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h1>{title}</h1>
      <p>{children}</p>
    </>
  )
}

function HariIni({ data }: { data: DataLayer }) {
  return <Area title="Hari Ini">Tiada Temu Janji pada {useToday(data)}.</Area>
}

function Lagi({ settings, onSignOut }: { settings: Settings; onSignOut: () => void }) {
  return (
    <>
      <h1>Lagi</h1>
      <dl>
        <dt>Nama perniagaan</dt>
        <dd>{settings.businessName ?? 'Belum ditetapkan'}</dd>
      </dl>
      <button type="button" className="button-outline" onClick={onSignOut}>
        Log Keluar
      </button>
    </>
  )
}
