import { useEffect } from 'react'

/** Runs when the Pemilik comes back to the app, and when internet comes back. */
export function useOnReturn(onReturn: () => void) {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') onReturn()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onReturn)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onReturn)
    }
  }, [onReturn])
}
