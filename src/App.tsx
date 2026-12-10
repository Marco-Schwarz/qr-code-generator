import { CircleAlert, Download, Eye, FileCode2, QrCode, RotateCcw, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import ColorField from './ColorField'
import Editor from './Editor'
import { readLogo } from './logo'
import { exportPng, getWarnings, renderQr } from './qr'
import ScanStatus from './ScanStatus'
import { checkColor, defaultPreviewBackground, defaults, loadSettings, storeSettings } from './settings'
import type { Settings } from './settings'
import './App.css'

type Preview =
  | { settings: Settings; error: string }
  | { settings: Settings; url: string; svg: Blob }

const backgrounds = [
  { mode: 'white', label: 'Weiß' },
  { mode: 'black', label: 'Schwarz' },
  { mode: 'checkerboard', label: 'Schachbrett' },
] as const

function App() {
  const [configuration, setConfiguration] = useState(loadSettings)
  const { settings, previewBackground } = configuration
  const [preview, setPreview] = useState<Preview>()
  const [storageError, setStorageError] = useState(false)
  const [logoError, setLogoError] = useState('')
  const [exportError, setExportError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [editorVersion, setEditorVersion] = useState(0)
  const uploadVersion = useRef(0)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        storeSettings(configuration)
        setStorageError(false)
      } catch {
        setStorageError(true)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [configuration])

  useEffect(() => {
    if (!settings.content) return
    let cancelled = false
    let url: string | undefined
    const timer = window.setTimeout(async () => {
      try {
        const svg = await renderQr(settings)
        if (cancelled) return
        url = URL.createObjectURL(svg)
        setPreview({ settings, url, svg })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Der QR-Code konnte nicht erstellt werden.'
        if (!cancelled) setPreview({ settings, error: message })
      }
    }, 140)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      if (url) URL.revokeObjectURL(url)
    }
  }, [settings])

  const current = preview?.settings === settings ? preview : undefined
  const ready = current && 'url' in current ? current : undefined
  const generateError = current && 'error' in current ? current.error : ''
  const scanColor = settings.transparent ? checkColor(previewBackground) : settings.background
  const checkerboard = settings.transparent && previewBackground.mode === 'checkerboard'
  const warnings = getWarnings(settings, scanColor)

  const change = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setConfiguration((previous) => previous.settings[key] === value ? previous
      : { ...previous, settings: { ...previous.settings, [key]: value } })
    setExportError('')
  }

  const uploadLogo = async (file: File) => {
    const version = ++uploadVersion.current
    setLogoError('')
    try {
      const logo = await readLogo(file)
      if (version === uploadVersion.current) change('logo', logo)
    } catch (error) {
      if (version === uploadVersion.current) {
        setLogoError(error instanceof Error ? error.message : 'Das Logo konnte nicht gelesen werden.')
      }
    }
  }

  const removeLogo = () => {
    uploadVersion.current++
    setLogoError('')
    change('logo', null)
  }

  const reset = () => {
    uploadVersion.current++
    setLogoError('')
    setExportError('')
    setConfiguration({ settings: { ...defaults }, previewBackground: defaultPreviewBackground })
    setEditorVersion((version) => version + 1)
  }

  const download = async (format: 'png' | 'svg') => {
    if (!ready || exporting) return
    setExportError('')
    setExporting(true)
    const source = URL.createObjectURL(ready.svg)
    try {
      const blob = format === 'svg' ? ready.svg : await exportPng(source, settings.size, settings.printSize)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `qr-code.${format}`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      setExportError('Der Download ist fehlgeschlagen. Versuche es erneut.')
    } finally {
      URL.revokeObjectURL(source)
      setExporting(false)
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brand"><span className="brand-icon"><QrCode size={23} strokeWidth={2.25} /></span> QR Studio</div>
          <button type="button" className="button reset-button" onClick={reset}><RotateCcw size={16} /> Zurücksetzen</button>
        </div>
      </header>

      <main className="shell main">
        <div className="intro">
          <h1>QR-Code-Generator</h1>
          <p>Gestalte deinen QR-Code und lade ihn als PNG oder SVG herunter.</p>
        </div>

        <div className="workspace">
          <Editor key={editorVersion} settings={settings} change={change}
            uploadLogo={uploadLogo} removeLogo={removeLogo} logoError={logoError} />

          <section className="panel preview-panel" aria-labelledby="preview-heading">
            <div className="preview-heading">
              <h2 id="preview-heading"><span className="section-title"><span className="section-icon"><Eye size={18} /></span>Live-Vorschau</span></h2>
              <span className="dimensions">{settings.size} × {settings.size} px</span>
            </div>
            <div className="preview-stage">
              <div className={`qr-tile${checkerboard ? ' checkerboard' : ''}${ready ? '' : ' empty-tile'}`}
                style={ready && settings.transparent && !checkerboard ? { backgroundColor: scanColor } : undefined}>
                {ready ? <img src={ready.url} alt="Vorschau des generierten QR-Codes" /> : (
                  <div className="placeholder" role="status">
                    <QrCode size={36} strokeWidth={1.4} />
                    <span>{generateError || (settings.content ? 'QR-Code wird erstellt …' : 'Gib eine URL oder einen Text ein.')}</span>
                  </div>
                )}
              </div>
            </div>

            {settings.transparent && (
              <fieldset className="shape-field preview-background">
                <legend>Vorschau- und Prüfhintergrund</legend>
                <div className="shape-options">
                  {backgrounds.map(({ mode, label }) => (
                    <button className="shape-option" type="button" key={mode}
                      aria-pressed={previewBackground.mode === mode}
                      onClick={() => setConfiguration((previous) => ({
                        ...previous, previewBackground: { ...previous.previewBackground, mode },
                      }))}>{label}</button>
                  ))}
                </div>
                <ColorField label="Individuelle Prüffarbe" value={previewBackground.custom}
                  onChange={(value) => setConfiguration((previous) => ({
                    ...previous, previewBackground: { mode: 'custom', custom: value.toUpperCase() },
                  }))} />
              </fieldset>
            )}
            {ready && <ScanStatus key={ready.url} url={ready.url} settings={settings} color={scanColor} />}
            {warnings.length > 0 && (
              <ul className="warnings">
                {warnings.map((warning) => <li key={warning}><CircleAlert size={16} />{warning}</li>)}
              </ul>
            )}

            <div className="export-section">
              <h3>Download</h3>
              <div className="download-actions">
                <button type="button" className="button primary" disabled={!ready || exporting} onClick={() => download('png')}>
                  <Download size={18} /> PNG
                </button>
                <button type="button" className="button secondary" disabled={!ready || exporting} onClick={() => download('svg')}>
                  <FileCode2 size={18} /> SVG
                </button>
              </div>
              {exportError && <p className="error" role="alert">{exportError}</p>}
            </div>
          </section>
        </div>

        <footer className="footer">
          <ShieldCheck size={17} />
          <span>{storageError ? 'Der Browser konnte die Einstellungen nicht speichern.' : 'Inhalte, Logos und Einstellungen bleiben in diesem Browser.'}</span>
        </footer>
      </main>
    </>
  )
}

export default App
