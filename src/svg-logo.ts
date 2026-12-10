export const svgNamespace = 'http://www.w3.org/2000/svg'
export const svgLogoByteLimit = 1024 * 1024

const shapes = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'text', 'tspan'])
const elements = new Set([...shapes, 'svg', 'g', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask'])
const attributes = new Set([
  'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'fr', 'dx', 'dy',
  'width', 'height', 'd', 'points', 'transform', 'viewBox', 'preserveAspectRatio',
  'gradientUnits', 'gradientTransform', 'spreadMethod', 'offset', 'clipPathUnits', 'maskUnits', 'maskContentUnits',
])
const presentation = new Set([
  'fill', 'stroke', 'color', 'fill-rule', 'clip-rule', 'opacity', 'fill-opacity', 'stroke-opacity',
  'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray',
  'stroke-dashoffset', 'stop-color', 'stop-opacity', 'clip-path', 'mask', 'visibility', 'display',
  'font-family', 'font-size', 'font-style', 'font-weight', 'text-anchor', 'dominant-baseline',
])
const units: Record<string, number> = { '': 1, px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, pc: 16 }
const invalidSvg = 'Das SVG-Logo ist ungültig oder enthält keine unterstützten Vektorformen.'

function length(value: string | null) {
  const match = value?.trim().match(/^(\d*\.?\d+(?:e[+-]?\d+)?)(px|in|cm|mm|pt|pc)?$/i)
  return match ? Number(match[1]) * units[match[2]?.toLowerCase() ?? ''] : NaN
}

function presentationValue(name: string, value: string, ids: Map<string, string>) {
  const reference = /^url\(\s*['"]?#([\w:.-]+)['"]?\s*\)$/i.exec(value)
  if (reference) {
    const id = ids.get(reference[1])
    return id && ['fill', 'stroke', 'clip-path', 'mask'].includes(name) ? `url(#${id})` : undefined
  }
  if (name === 'clip-path' || name === 'mask') return value === 'none' ? value : undefined
  // CSS escapes, comments, strings and arbitrary functions are outside the supported presentation subset.
  if (/^[\w#.+%, -]+$/.test(value)) return value
  if (['fill', 'stroke', 'color', 'stop-color'].includes(name)
    && /^(?:rgba?|hsla?)\([\d.,% +/-]+\)$/i.test(value)) return value
}

export function sanitizeSvgLogo(source: string) {
  if (source.length > svgLogoByteLimit || /<!\s*(?:doctype|entity)\b/i.test(source)) throw new Error(invalidSvg)
  const input = new DOMParser().parseFromString(source, 'image/svg+xml')
  const root = input.documentElement
  if (root.localName !== 'svg' || (root.namespaceURI !== svgNamespace && root.namespaceURI !== null)
    || input.getElementsByTagNameNS('*', 'parsererror').length) throw new Error(invalidSvg)

  const width = length(root.getAttribute('width'))
  const height = length(root.getAttribute('height'))
  const rawBox = root.getAttribute('viewBox')
  const box = rawBox ? rawBox.trim().split(/[\s,]+/).map(Number) : [0, 0, width, height]
  if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) throw new Error(invalidSvg)
  const useDimensions = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
  const aspect = useDimensions ? width / height : box[2] / box[3]
  if (!Number.isFinite(aspect) || aspect <= 0) throw new Error(invalidSvg)

  const ids = new Map<string, string>()
  const supported = new Set<Element>()
  let visibleShape = false
  function collect(element: Element, depth: number, definition: boolean) {
    if (!elements.has(element.localName) || element.namespaceURI !== root.namespaceURI) return
    if (depth > 64 || supported.size >= 4096) throw new Error(invalidSvg)
    supported.add(element)
    const id = element.getAttribute('id')
    if (id && /^[\w:.-]+$/.test(id) && !ids.has(id)) ids.set(id, `qr-logo-${ids.size + 1}`)
    const inDefinition = definition || ['defs', 'mask', 'clipPath', 'linearGradient', 'radialGradient'].includes(element.localName)
    if (!inDefinition && shapes.has(element.localName)) visibleShape = true
    for (const child of element.children) collect(child, depth + 1, inDefinition)
  }
  collect(root, 0, false)
  if (!visibleShape) throw new Error(invalidSvg)

  const output = document.implementation.createDocument(svgNamespace, '', null)
  const usedIds = new Set<string>()
  function copy(element: Element) {
    const clean = output.createElementNS(svgNamespace, element.localName)
    const id = ids.get(element.getAttribute('id') ?? '')
    if (id && !usedIds.has(id)) {
      clean.setAttribute('id', id)
      usedIds.add(id)
    }
    const copyPresentation = (name: string, value: string) => {
      if (!presentation.has(name)) return
      const safe = presentationValue(name, value.trim(), ids)
      if (safe !== undefined) clean.setAttribute(name, safe)
    }
    for (const attr of element.attributes) {
      if (attr.namespaceURI !== null) continue
      if (attributes.has(attr.name)) clean.setAttribute(attr.name, attr.value)
      else copyPresentation(attr.name, attr.value)
    }
    for (const rule of (element.getAttribute('style') ?? '').split(';')) {
      const colon = rule.indexOf(':')
      if (colon !== -1) copyPresentation(rule.slice(0, colon).trim().toLowerCase(), rule.slice(colon + 1))
    }
    for (const child of element.childNodes) {
      if (child instanceof Element && supported.has(child)) clean.append(copy(child))
      else if (child.nodeType === Node.TEXT_NODE && ['text', 'tspan'].includes(element.localName)) {
        clean.append(output.createTextNode(child.textContent ?? ''))
      }
    }
    return clean
  }

  const clean = copy(root)
  clean.setAttribute('viewBox', box.join(' '))
  clean.setAttribute('width', String(Math.min(1, aspect) * 512))
  clean.setAttribute('height', String(Math.min(1, 1 / aspect) * 512))
  const svg = new XMLSerializer().serializeToString(clean)
  if (svg.length > svgLogoByteLimit) throw new Error(invalidSvg)
  return svg
}
