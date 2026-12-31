import { useEffect, useId, useRef, type ReactNode } from 'react'
import type { SaveProblem } from '../data/saving.ts'
import { SaveProblemMessage } from './SaveProblemMessage.tsx'

/** Asks before something is deleted. Nothing happens unless `onConfirm` runs. */
export function ConfirmDialog(props: {
  title: string
  children: ReactNode
  /** Something is being saved, here or elsewhere. */
  busy: boolean
  saving: boolean
  problem: SaveProblem | null
  onConfirm: () => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => dialog.current?.showModal(), [])

  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (props.saving) event.preventDefault()
      }}
      onClose={props.onClose}
    >
      <h2 id={titleId}>{props.title}</h2>
      <p>{props.children}</p>
      <SaveProblemMessage problem={props.problem} />
      <div className="actions">
        <button type="button" className="button-outline" onClick={props.onClose} disabled={props.saving}>
          Kembali
        </button>
        <button type="button" className="button-outline destructive" onClick={props.onConfirm} disabled={props.busy}>
          {props.saving ? 'Memadam…' : 'Padam'}
        </button>
      </div>
    </dialog>
  )
}
