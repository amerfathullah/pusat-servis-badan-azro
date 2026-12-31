import { useState } from 'react'
import type { DataLayer, SignInProblem } from '../data/data-layer.ts'

const PROBLEMS: Record<SignInProblem, string> = {
  cancelled: 'Log masuk tidak selesai. Sila cuba lagi.',
  blocked: 'Tetingkap log masuk disekat. Benarkan tetingkap timbul untuk aplikasi ini, kemudian cuba lagi.',
  offline: 'Tiada sambungan internet. Sambungkan peranti ini ke internet, kemudian cuba lagi.',
  failed: 'Log masuk gagal. Tunggu sebentar, kemudian cuba lagi.',
}

export function SignIn({ data, ended }: { data: DataLayer; ended: boolean }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(ended ? 'Sesi anda telah tamat. Sila log masuk semula.' : null)

  async function signIn() {
    setBusy(true)
    setMessage(null)
    const problem = await data.signIn()
    setBusy(false)
    if (problem) setMessage(PROBLEMS[problem])
  }

  return (
    <div className="sign-in">
      <header className="charcoal-hero">
        <div className="lockup">
          <img src="/ikon/ikon-512.png" alt="" width="144" height="144" />
          <span>Pusat Servis Badan Azro</span>
        </div>
      </header>
      <main>
        <h1>Selamat datang (percubaan)</h1>
        <p className="lead">Log masuk untuk menguruskan Temu Janji, Pelanggan dan Kewangan.</p>
        {message && (
          <p className="attention" role="alert">
            {message}
          </p>
        )}
        <button type="button" className="button-primary" onClick={signIn} disabled={busy}>
          {busy ? 'Sedang log masuk…' : 'Log masuk dengan Google'}
        </button>
      </main>
    </div>
  )
}
