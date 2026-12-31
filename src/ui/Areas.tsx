import type { ComponentType } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useMatch } from 'react-router'
import type { DataLayer, Settings } from '../data/data-layer.ts'
import { isDate } from '../dates.ts'
import { AddTemuJanji } from './AddTemuJanji.tsx'
import { HariIni } from './HariIni.tsx'
import { CalendarIcon, MoreIcon, PeopleIcon, WalletIcon } from './icons.tsx'
import { MonthScreen } from './MonthScreen.tsx'
import { ADD_TEMU_JANJI, MONTH, TEMU_JANJI } from './paths.ts'
import { PelangganRecord } from './PelangganRecord.tsx'
import { PelangganScreen } from './PelangganScreen.tsx'
import { SavesProvider } from './Saves.tsx'
import { ServisScreen } from './ServisScreen.tsx'
import { TemuJanjiRecord } from './TemuJanjiRecord.tsx'

interface AreaProps {
  data: DataLayer
  settings: Settings
  onSignOut: () => void
}

const AREAS: { path: string; label: string; Icon: ComponentType; Body: ComponentType<AreaProps> }[] = [
  { path: '/hari-ini', label: 'Hari Ini', Icon: CalendarIcon, Body: HariIni },
  { path: '/pelanggan', label: 'Pelanggan', Icon: PeopleIcon, Body: PelangganScreen },
  { path: '/kewangan', label: 'Kewangan', Icon: WalletIcon, Body: Kewangan },
  { path: '/lagi', label: 'Lagi', Icon: MoreIcon, Body: Lagi },
]

export function Areas(props: AreaProps) {
  const { pathname } = useLocation()
  const when = useMatch(`${MONTH}/:when`)?.params.when ?? ''
  return (
    <SavesProvider>
      <header className="nav-bar">
        <img src="/ikon/ikon-192.png" alt="" width="40" height="40" />
        <span>Azro</span>
      </header>
      {/* One set of tabs: the stylesheet puts it at the bottom on a phone and at the top from 768px. */}
      <nav className="tabs" aria-label="Menu utama">
        {AREAS.map(({ path, label, Icon }) => (
          <NavLink key={path} to={path} className="tab">
            <Icon />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="content">
        <Routes>
          {AREAS.map(({ path, label, Body }) => (
            <Route
              key={path}
              path={path}
              element={
                <>
                  <h1>{label}</h1>
                  <Body {...props} />
                </>
              }
            />
          ))}
          <Route path={ADD_TEMU_JANJI} element={<AddTemuJanji data={props.data} />} />
          <Route path={`${TEMU_JANJI}/:id`} element={<TemuJanjiRecord data={props.data} />} />
          <Route path={`${MONTH}/:when`} element={<MonthScreen data={props.data} />} />
          <Route path="/pelanggan/:id" element={<PelangganRecord data={props.data} />} />
          <Route path="/lagi/servis" element={<ServisScreen data={props.data} />} />
          <Route path="*" element={<Navigate to="/hari-ini" replace />} />
        </Routes>
      </main>
      {pathname !== ADD_TEMU_JANJI && (
        <Link to={ADD_TEMU_JANJI} state={{ from: pathname, date: isDate(when) ? when : undefined }} className="button-floating">
          Tambah Temu Janji
        </Link>
      )}
    </SavesProvider>
  )
}

function Kewangan() {
  return <p>Belum ada Wang Masuk atau Wang Keluar.</p>
}

function Lagi({ settings, onSignOut }: AreaProps) {
  return (
    <>
      <dl>
        <dt>Nama perniagaan</dt>
        <dd>{settings.businessName ?? 'Belum ditetapkan'}</dd>
      </dl>
      <Link to="/lagi/servis" className="text-link">
        Servis <span aria-hidden="true">›</span>
      </Link>
      <button type="button" className="button-outline" onClick={onSignOut}>
        Log Keluar
      </button>
    </>
  )
}
