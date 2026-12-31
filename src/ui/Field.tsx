import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'

interface FieldProps {
  label: string
  /** What to fix, when what was typed cannot be saved. */
  error?: string | false
}

/** A labelled input that says underneath what to fix. */
export function Field({ label, error, ...input }: InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  return (
    <Labelled label={label} error={error}>
      {(field) => <input type="text" autoComplete="off" {...field} {...input} />}
    </Labelled>
  )
}

/** The same, for text that can take several lines. */
export function LongField({ label, error, ...area }: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps) {
  return (
    <Labelled label={label} error={error}>
      {(field) => <textarea rows={3} autoComplete="off" {...field} {...area} />}
    </Labelled>
  )
}

function Labelled(props: FieldProps & { children: (field: { id: string; 'aria-invalid': boolean; 'aria-describedby': string }) => ReactNode }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{props.label}</label>
      {props.children({ id, 'aria-invalid': !!props.error, 'aria-describedby': `${id}-error` })}
      <p id={`${id}-error`} className="attention">
        {props.error}
      </p>
    </div>
  )
}
