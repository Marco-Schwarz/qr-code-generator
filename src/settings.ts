import type { CornerDotType, CornerSquareType, DotType, ErrorCorrectionLevel } from 'qr-code-styling'
import { restoreLogo } from './logo'
import type { Logo } from './logo'

export const pointShapes = ['square', 'rounded', 'dots'] as const satisfies readonly DotType[]
export const frameShapes = ['square', 'extra-rounded', 'dot'] as const satisfies readonly CornerSquareType[]
export const centerShapes = ['square', 'rounded', 'dot'] as const satisfies readonly CornerDotType[]
export const correctionLevels = ['L', 'M', 'Q', 'H'] as const satisfies readonly ErrorCorrectionLevel[]
export const limits = { size: [256, 4096], printSize: [10, 1000], margin: [0, 16], logoSize: [10, 40], logoGap: [0, 8] } as const

export interface Settings {
  content: string
  foreground: string
  background: string
  transparent: boolean
  points: typeof pointShapes[number]
  outerShape: typeof frameShapes[number]
  outerColor: string
  innerShape: typeof centerShapes[number]
  innerColor: string
  logo: Logo | null
  logoSize: number
  logoGap: number
  size: number
  printSize: number
  margin: number
  correction: ErrorCorrectionLevel
}

export const defaults: Settings = {
  content: 'https://example.com',
  foreground: '#111827',
  background: '#FFFFFF',
  transparent: false,
  points: 'square',
  outerShape: 'square',
  outerColor: '#111827',
  innerShape: 'square',
  innerColor: '#111827',
  logo: null,
  logoSize: 24,
  logoGap: 2,
  size: 1024,
  printSize: 85,
  margin: 4,
  correction: 'M',
}

const storageKey = 'qr-studio.settings.v1'
export const isHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value)

const previewModes = ['white', 'black', 'checkerboard', 'custom'] as const
export interface PreviewBackground {
  mode: typeof previewModes[number]
  custom: string
}
export const defaultPreviewBackground: PreviewBackground = { mode: 'checkerboard', custom: '#FFFFFF' }
export const previewColors = { white: '#FFFFFF', black: '#000000' }

export function checkColor(background: PreviewBackground) {
  if (background.mode === 'custom') return background.custom
  return background.mode === 'black' ? previewColors.black : previewColors.white
}

interface Configuration {
  settings: Settings
  previewBackground: PreviewBackground
}

export function loadSettings(): Configuration {
  const initial = { settings: defaults, previewBackground: defaultPreviewBackground }
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return initial
    const values: Record<string, unknown> = Object.fromEntries(Object.entries(raw))
    const choice = <T extends string>(key: string, choices: readonly T[], fallback: T) =>
      choices.find((item) => item === values[key]) ?? fallback
    const color = (key: 'foreground' | 'background' | 'outerColor' | 'innerColor') => {
      const value = values[key]
      return typeof value === 'string' && isHex(value) ? value : defaults[key]
    }
    const number = (key: keyof typeof limits) => {
      const value = values[key]
      const [min, max] = limits[key]
      return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
        ? value : defaults[key]
    }
    const settings: Settings = {
      content: typeof values.content === 'string' ? values.content : defaults.content,
      foreground: color('foreground'),
      background: color('background'),
      transparent: values.transparent === true,
      points: choice('points', pointShapes, defaults.points),
      outerShape: choice('outerShape', frameShapes, defaults.outerShape),
      outerColor: color('outerColor'),
      innerShape: choice('innerShape', centerShapes, defaults.innerShape),
      innerColor: color('innerColor'),
      logo: restoreLogo(values.logo),
      logoSize: number('logoSize'),
      logoGap: number('logoGap'),
      size: number('size'),
      printSize: number('printSize'),
      margin: number('margin'),
      correction: choice('correction', correctionLevels, defaults.correction),
    }
    const previewBackground: PreviewBackground = {
      mode: choice('previewMode', previewModes, defaultPreviewBackground.mode),
      custom: typeof values.previewColor === 'string' && isHex(values.previewColor)
        ? values.previewColor.toUpperCase() : defaultPreviewBackground.custom,
    }
    return { settings, previewBackground }
  } catch {
    return initial
  }
}

export function storeSettings({ settings, previewBackground }: Configuration) {
  localStorage.setItem(storageKey, JSON.stringify({
    ...settings, previewMode: previewBackground.mode, previewColor: previewBackground.custom,
  }))
}
