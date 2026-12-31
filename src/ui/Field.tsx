import { useId, type InputHTMLAttributes } from 'react'

/** A labelled input that says underneath what to fix. */
export function Field({ label, error, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; error: string | false }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" autoComplete="off" aria-invalid={!!error} aria-describedby={`${id}-error`} {...input} />
      <p id={`${id}-error`} className="attention">
        {error}
      </p>
    </div>
  )
}
