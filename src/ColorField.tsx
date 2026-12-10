import { useId, useState } from 'react'
import { isHex } from './settings'

export default function ColorField({ label, value, onChange, disabled }: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const [draft, setDraft] = useState(value)
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="color-field">
        <input type="color" value={value} aria-label={`${label} auswählen`} disabled={disabled}
          onChange={(event) => {
            setDraft(event.target.value)
            onChange(event.target.value)
          }} />
        <input id={id} type="text" value={draft.toUpperCase()} spellCheck={false} autoComplete="off"
          disabled={disabled} maxLength={7} aria-invalid={!isHex(draft)}
          onChange={(event) => {
            setDraft(event.target.value)
            if (isHex(event.target.value)) onChange(event.target.value)
          }}
          onBlur={() => setDraft(value)} />
      </div>
    </div>
  )
}
