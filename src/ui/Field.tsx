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

export const tooLong = (what: string, longest: number) => `${what} terlalu panjang. Hadnya ${longest} aksara.`

export const UNUSABLE_PHONE =
  'Nombor telefon ini tidak boleh digunakan. Taip seperti 012-345 6789, atau mulakan dengan + untuk nombor luar negara.'

/** Takes the Pemilik to the first control whose name is in `wrong`. */
export function focusFirstWrong(form: HTMLFormElement, wrong: object) {
  const first = [...form.elements].find((element) => (element.getAttribute('name') ?? '') in wrong)
  if (first instanceof HTMLElement) first.focus()
}
