import { Component, type ReactNode } from 'react'
import { Notice } from './Notice.tsx'

/** The last resort: a fault in a screen shows a message instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <Notice title="Maaf, berlaku masalah" action="Muat Semula" onAction={() => window.location.reload()}>
        Muat semula aplikasi untuk menyambung kerja anda.
      </Notice>
    )
  }
}
