import { ChevronDown, ImagePlus, Link2, Palette, SlidersHorizontal, Upload, X } from 'lucide-react'
import { useId, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import ColorField from './ColorField'
import { logoSource } from './logo'
import { centerShapes, correctionLevels, frameShapes, limits, pointShapes } from './settings'
import type { Settings } from './settings'

interface EditorProps {
  settings: Settings
  change: <K extends keyof Settings>(key: K, value: Settings[K]) => void
  uploadLogo: (file: File) => void
  removeLogo: () => void
  logoError: string
}

function ShapeSelect<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: readonly T[]
  onChange: (value: T) => void
}) {
  const names: Record<string, string> = { square: 'Quadratisch', rounded: 'Abgerundet', 'extra-rounded': 'Abgerundet', dot: 'Kreis' }
  return (
    <label className="field">
      <span>{label}</span>
      <span className="select-wrap">
        <select value={value} onChange={(event) => {
          const option = options.find((item) => item === event.target.value)
          if (option) onChange(option)
        }}>
          {options.map((option) => <option key={option} value={option}>{names[option]}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </span>
    </label>
  )
}

function RangeField({ label, value, unit, bounds, step = 1, onChange }: {
  label: string
  value: number
  unit: string
  bounds: readonly [number, number]
  step?: number
  onChange: (value: number) => void
}) {
  const labelId = useId()
  return (
    <label className="field">
      <span className="range-label"><span id={labelId}>{label}</span><span className="range-value" aria-hidden="true">{value.toLocaleString('de-DE')} {unit}</span></span>
      <input type="range" min={bounds[0]} max={bounds[1]} step={step} value={value}
        aria-labelledby={labelId}
        aria-valuetext={`${value.toLocaleString('de-DE')} ${unit}`}
        onChange={(event) => onChange(event.target.valueAsNumber)} />
    </label>
  )
}

function NumberField({ label, value, bounds, onChange }: {
  label: string
  value: number
  bounds: readonly [number, number]
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  const [min, max] = bounds
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" min={min} max={max} step={1} value={draft}
        onChange={(event) => {
          setDraft(event.target.value)
          const number = event.target.valueAsNumber
          if (Number.isInteger(number) && number >= min && number <= max) onChange(number)
        }}
        onBlur={() => setDraft(String(value))} />
    </label>
  )
}

function SectionTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <span className="section-title"><span className="section-icon">{icon}</span>{children}</span>
}

const pointLabels = { square: 'Quadratisch', rounded: 'Abgerundet', dots: 'Punkte' }
const correctionLabels = { L: 'L · Niedrig', M: 'M · Mittel', Q: 'Q · Hoch', H: 'H · Sehr hoch' }

export default function Editor({ settings, change, uploadLogo, removeLogo, logoError }: EditorProps) {
  const handleUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) uploadLogo(file)
    event.target.value = ''
  }

  return (
    <div className="editor">
      <section className="panel editor-section" aria-labelledby="content-heading">
        <h2 id="content-heading"><SectionTitle icon={<Link2 size={18} />}>Inhalt</SectionTitle></h2>
        <label className="field">
          <span>URL oder Freitext</span>
          <textarea value={settings.content} placeholder="https:// oder einen Text eingeben"
            onChange={(event) => change('content', event.target.value)} />
        </label>
      </section>

      <section className="panel editor-section" aria-labelledby="design-heading">
        <h2 id="design-heading"><SectionTitle icon={<Palette size={18} />}>Design</SectionTitle></h2>
        <div className="field-grid">
          <ColorField label="Vordergrund" value={settings.foreground} onChange={(value) => change('foreground', value)} />
          <ColorField label="Hintergrund" value={settings.background} disabled={settings.transparent}
            onChange={(value) => change('background', value)} />
        </div>
        <label className="switch-row">
          <input type="checkbox" role="switch" checked={settings.transparent}
            onChange={(event) => change('transparent', event.target.checked)} />
          Transparenter Hintergrund
        </label>
        <fieldset className="shape-field">
          <legend>Punktform</legend>
          <div className="shape-options">
            {pointShapes.map((shape) => (
              <label className="shape-option" key={shape}>
                <input type="radio" name="points" checked={settings.points === shape}
                  onChange={() => change('points', shape)} />
                <span className={`shape-sample ${shape}`} aria-hidden="true"><i /><i /><i /><i /></span>
                {pointLabels[shape]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field-grid corner-fields">
          <ShapeSelect label="Äußere Eckform" value={settings.outerShape} options={frameShapes}
            onChange={(value) => change('outerShape', value)} />
          <ColorField label="Äußere Eckfarbe" value={settings.outerColor} onChange={(value) => change('outerColor', value)} />
          <ShapeSelect label="Innere Eckform" value={settings.innerShape} options={centerShapes}
            onChange={(value) => change('innerShape', value)} />
          <ColorField label="Innere Eckfarbe" value={settings.innerColor} onChange={(value) => change('innerColor', value)} />
        </div>
      </section>

      <details className="panel editor-section">
        <summary>
          <SectionTitle icon={<ImagePlus size={18} />}>Logo</SectionTitle>
          <ChevronDown className="disclosure-icon" size={18} aria-hidden="true" />
        </summary>
        <div className="details-body">
          {settings.logo && (
            <div className="logo-file">
              <img src={logoSource(settings.logo)} alt="" />
              <span>{settings.logo.name}</span>
              <button type="button" className="icon-button" aria-label="Logo entfernen" onClick={removeLogo}><X size={18} /></button>
            </div>
          )}
          <label className="upload">
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" onChange={handleUpload} />
            <Upload size={19} aria-hidden="true" />
            <span>{settings.logo ? 'Logo ersetzen' : 'Logo auswählen'}<small>PNG, JPEG, WebP bis 10 MB · SVG bis 1 MB</small></span>
          </label>
          {logoError && <p className="error" role="alert">{logoError}</p>}
          {settings.logo && (
            <>
              <RangeField label="Logogröße" value={settings.logoSize} unit="%" bounds={limits.logoSize} onChange={(value) => change('logoSize', value)} />
              <RangeField label="Logoabstand" value={settings.logoGap / 4} unit="Module"
                bounds={[0, 2]} step={0.25} onChange={(value) => change('logoGap', value * 4)} />
            </>
          )}
        </div>
      </details>

      <details className="panel editor-section">
        <summary>
          <SectionTitle icon={<SlidersHorizontal size={18} />}>Ausgabe &amp; Scanbarkeit</SectionTitle>
          <ChevronDown className="disclosure-icon" size={18} aria-hidden="true" />
        </summary>
        <div className="details-body">
          <div className="field-grid">
            <NumberField label="Auflösung (px je Seite)" value={settings.size} bounds={limits.size}
              onChange={(value) => change('size', value)} />
            <NumberField label="Druckgröße (mm je Seite)" value={settings.printSize} bounds={limits.printSize}
              onChange={(value) => change('printSize', value)} />
          </div>
          <p className="field-hint">{Math.round(settings.size * 25.4 / settings.printSize)} dpi beim PNG-Export</p>
          <div className="field-grid">
            <label className="field">
              <span>Fehlerkorrektur</span>
              <span className="select-wrap">
                <select value={settings.correction} onChange={(event) => {
                  const level = correctionLevels.find((item) => item === event.target.value)
                  if (level) change('correction', level)
                }}>
                  {correctionLevels.map((level) => <option key={level} value={level}>{correctionLabels[level]}</option>)}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </span>
            </label>
            <RangeField label="Außenrand" value={settings.margin} unit="Module" bounds={limits.margin}
              onChange={(value) => change('margin', value)} />
          </div>
        </div>
      </details>
    </div>
  )
}
