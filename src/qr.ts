import jsQR from 'jsqr'
import qrcode from 'qrcode-generator'
import QRCodeStyling from 'qr-code-styling'
import { loadImage } from './logo'
import { setPngPrintSize } from './png'
import type { Settings } from './settings'
import { svgNamespace } from './svg-logo'

function svgElement(document: Document, tag: string, attributes: Record<string, string | number>) {
  const element = document.createElementNS(svgNamespace, tag)
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value))
  return element
}

function addLogo(document: Document, settings: Settings, moduleCount: number, margin: number) {
  if (!settings.logo) return
  const svg = document.documentElement
  const moduleSize = Math.floor((settings.size - 2 * margin) / moduleCount)
  const side = moduleSize * moduleCount * settings.logoSize / 100
  const gap = moduleSize * settings.logoGap / 4
  const start = (settings.size - side) / 2
  const logoBox = { x: start, y: start, width: side, height: side }
  const mask = svgElement(document, 'mask', { id: 'logo-clearance', maskUnits: 'userSpaceOnUse' })
  const full = { x: 0, y: 0, width: settings.size, height: settings.size }
  mask.append(
    svgElement(document, 'rect', { ...full, fill: 'white' }),
    svgElement(document, 'rect', {
      x: start - gap, y: start - gap, width: side + gap * 2, height: side + gap * 2, fill: 'black',
    }),
  )

  const group = svgElement(document, 'g', { mask: 'url(#logo-clearance)' })
  for (const element of [...svg.children]) {
    if (element.localName !== 'defs') group.append(element)
  }
  svg.append(mask)
  if (!settings.transparent) svg.append(svgElement(document, 'rect', { ...full, fill: settings.background }))
  svg.append(group)
  if ('svg' in settings.logo) {
    const logoDocument = new DOMParser().parseFromString(settings.logo.svg, 'image/svg+xml')
    const logo = document.importNode(logoDocument.documentElement, true)
    const aspect = Number(logo.getAttribute('width')) / Number(logo.getAttribute('height'))
    const width = side * Math.min(1, aspect)
    const height = side * Math.min(1, 1 / aspect)
    logo.setAttribute('x', String((settings.size - width) / 2))
    logo.setAttribute('y', String((settings.size - height) / 2))
    logo.setAttribute('width', String(width))
    logo.setAttribute('height', String(height))
    svg.append(logo)
  } else {
    svg.append(svgElement(document, 'image', { ...logoBox, href: settings.logo.data }))
  }
}

export async function renderQr(settings: Settings) {
  const bytes = new TextEncoder().encode(settings.content)
  if (bytes.length > 2953) throw new Error('Der Inhalt ist zu lang für einen einzelnen QR-Code.')

  // Version 1.9.2 of qr-code-styling bundles a byte encoder that reads the low byte of each character.
  const data = String.fromCharCode(...bytes)
  const matrix = qrcode(0, settings.correction)
  matrix.addData(data, 'Byte')
  try {
    matrix.make()
  } catch {
    throw new Error('Der Inhalt ist für diese Fehlerkorrekturstufe zu lang. Kürze ihn oder wähle eine niedrigere Stufe.')
  }
  const moduleCount = matrix.getModuleCount()
  // Round the margin up so the generated quiet zone never falls short of the chosen module count.
  const margin = Math.ceil(settings.size * settings.margin / (moduleCount + 2 * settings.margin))
  const qr = new QRCodeStyling({
    type: 'svg',
    data,
    width: settings.size,
    height: settings.size,
    margin,
    qrOptions: { mode: 'Byte', errorCorrectionLevel: settings.correction },
    dotsOptions: { type: settings.points, color: settings.foreground },
    cornersSquareOptions: { type: settings.outerShape, color: settings.outerColor },
    cornersDotOptions: { type: settings.innerShape, color: settings.innerColor },
    backgroundOptions: { color: settings.transparent || settings.logo ? 'transparent' : settings.background },
  })
  const blob = await qr.getRawData('svg')
  if (!(blob instanceof Blob)) throw new Error('Der QR-Code konnte nicht erstellt werden.')
  const document = new DOMParser().parseFromString(await blob.text(), 'image/svg+xml')
  document.documentElement.setAttribute('width', `${settings.printSize}mm`)
  document.documentElement.setAttribute('height', `${settings.printSize}mm`)
  addLogo(document, settings, moduleCount, margin)
  return new Blob([new XMLSerializer().serializeToString(document)], { type: 'image/svg+xml' })
}

function rasterCanvas(size: number, willReadFrequently = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently })
  if (!context) throw new Error('Das Bild konnte nicht gerendert werden.')
  return { canvas, context }
}

export async function scanQr(url: string, settings: Settings, backgrounds: string[]) {
  const size = Math.min(settings.size, 720)
  const image = await loadImage(url)
  const { context } = rasterCanvas(size, true)
  return new Map([...new Set(backgrounds)].map((background) => {
    context.fillStyle = background
    context.fillRect(0, 0, size, size)
    context.drawImage(image, 0, 0, size, size)
    const { data } = context.getImageData(0, 0, size, size)
    return [background, jsQR(data, size, size)?.data === settings.content]
  }))
}

export async function exportPng(url: string, size: number, printSize: number) {
  const image = await loadImage(url)
  const { canvas, context } = rasterCanvas(size)
  context.drawImage(image, 0, 0, size, size)
  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('PNG konnte nicht erstellt werden.'))
    }, 'image/png')
  })
  return setPngPrintSize(png, size, printSize)
}

function luminance(hex: string) {
  const color = Number.parseInt(hex.slice(1), 16)
  const channels = [color >> 16, (color >> 8) & 255, color & 255].map((channel) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

export function hasLowContrast(settings: Settings, backgroundColor: string) {
  const background = luminance(backgroundColor)
  return [settings.foreground, settings.outerColor, settings.innerColor].some((color) => {
    const foreground = luminance(color)
    return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05) < 4.5
  })
}

export function getWarnings(settings: Settings, backgroundColor: string) {
  const warnings: string[] = []
  if (hasLowContrast(settings, backgroundColor)) warnings.push('Geringer Kontrast zwischen QR-Code und Hintergrund.')
  if (settings.margin < 4) warnings.push('Für zuverlässiges Scannen sind mindestens vier Module Außenrand empfohlen.')
  if (settings.logo && settings.logoSize > 30) warnings.push('Ein großes Logo kann zu viele Module verdecken.')
  if (settings.logo && settings.correction !== 'H') warnings.push('Für QR-Codes mit Logo ist Fehlerkorrekturstufe H empfohlen.')
  return warnings
}
