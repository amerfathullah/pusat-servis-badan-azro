import { useEffect, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { DataLayer } from '../data/data-layer.ts'
import { Areas } from './Areas.tsx'
import { Notice } from './Notice.tsx'
import { SignIn } from './SignIn.tsx'

/** Decides what the person may see. No area is shown until the database has allowed the account. */
export function App({ data }: { data: DataLayer }) {
  const access = useSyncExternalStore(data.subscribeAccess, data.access)
  const navigate = useNavigate()
  useAccessChecks(data)

  async function signOut() {
    await data.signOut()
    // The next person to sign in starts at Hari Ini.
    navigate('/', { replace: true })
  }

  switch (access.status) {
    case 'checking':
      return (
        <p className="loading" role="status">
          Memuatkan…
        </p>
      )
    case 'signed-out':
      return <SignIn data={data} ended={access.ended} />
    case 'refused':
      return access.lost ? (
        <Notice title="Akses anda telah ditamatkan" action="Log masuk semula" onAction={signOut}>
          Akaun {access.email} tidak lagi dibenarkan menggunakan aplikasi ini. Log masuk semula dengan akaun yang
          dibenarkan.
        </Notice>
      ) : (
        <Notice title="Akaun ini tidak dibenarkan" action="Log Keluar" onAction={signOut}>
          Anda log masuk sebagai {access.email}. Akaun ini tidak dibenarkan menggunakan aplikasi ini.
        </Notice>
      )
    case 'offline':
      return (
        <Notice title="Tiada sambungan internet" action="Cuba Lagi" onAction={data.recheckAccess}>
          Sambungkan peranti ini ke internet, kemudian cuba lagi.
        </Notice>
      )
    case 'failed':
      return (
        <Notice title="Aplikasi tidak dapat dibuka" action="Cuba Lagi" onAction={data.recheckAccess}>
          Berlaku masalah yang tidak dijangka. Tunggu sebentar, kemudian cuba lagi.
        </Notice>
      )
    case 'allowed':
      return <Areas data={data} settings={access.settings} onSignOut={signOut} />
  }
}

/** Access can end at any time, so ask again on every move, on return to the app, and when internet comes back. */
function useAccessChecks(data: DataLayer) {
  const { pathname } = useLocation()

  useEffect(() => {
    void data.recheckAccess()
  }, [data, pathname])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void data.recheckAccess()
    }
    const onOnline = () => void data.recheckAccess()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [data])
}
