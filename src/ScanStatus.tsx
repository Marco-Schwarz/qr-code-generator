import { CircleAlert, CircleCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { hasLowContrast, scanQr } from './qr'
import { previewColors } from './settings'
import type { Settings } from './settings'

export default function ScanStatus({ url, settings, color }: { url: string; settings: Settings; color: string }) {
  const [scan, setScan] = useState<{ color: string; results: Map<string, boolean> | null }>()

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      const backgrounds = settings.transparent ? [color, ...Object.values(previewColors)] : [color]
      const results = await scanQr(url, settings, backgrounds).catch(() => null)
      if (active) setScan({ color, results })
    }, 100)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [url, settings, color])

  const current = scan?.color === color ? scan : undefined
  const success = current?.results?.get(color)
  const primary = !current ? 'Scanprüfung läuft …'
    : current.results === null ? 'Scanprüfung nicht verfügbar'
    : success ? 'Lokal lesbar' : 'Lokal nicht lesbar'
  const backgroundName = color === previewColors.white ? 'Weiß' : color === previewColors.black ? 'Schwarz' : color
  const references = [
    { name: 'Weiß', color: previewColors.white },
    { name: 'Schwarz', color: previewColors.black },
  ]

  return (
    <div className={`scan-status ${success ? 'scan-success' : current ? 'scan-warning' : 'scan-pending'}`} role="status">
      {success ? <CircleCheck size={18} /> : <CircleAlert size={18} />}
      <div>
        <strong>{primary}</strong>
        {settings.transparent
          ? <span>Prüfhintergrund {backgroundName}</span>
          : current && <span>{success ? 'Der Inhalt wurde erfolgreich erkannt.' : 'Prüfe Kontrast, Rand und Logogröße.'}</span>}
        {settings.transparent && (
          <dl className="scan-reference">
            {references.map(({ name, color: reference }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  {current ? current.results === null ? 'Nicht verfügbar'
                    : current.results.get(reference) ? 'Lesbar' : 'Nicht lesbar' : 'Prüfung läuft …'}
                  {hasLowContrast(settings, reference) && <span> · geringer Kontrast</span>}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  )
}
