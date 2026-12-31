import type { ReactNode } from 'react'

/** A full-screen message with one way forward, for when the areas cannot be shown. */
export function Notice(props: { title: string; children: ReactNode; action: string; onAction: () => void }) {
  return (
    <main className="notice">
      <img src="/ikon/ikon-192.png" alt="" width="72" height="72" />
      <h1>{props.title}</h1>
      <p>{props.children}</p>
      <button type="button" className="button-primary" onClick={props.onAction}>
        {props.action}
      </button>
    </main>
  )
}
