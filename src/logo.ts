import { sanitizeSvgLogo, svgLogoByteLimit } from './svg-logo'

export type Logo = { name: string } & ({ data: string } | { svg: string })

export function logoSource(logo: Logo) {
  return 'svg' in logo ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logo.svg)}` : logo.data
}

export function restoreLogo(logo: unknown): Logo | null {
  if (typeof logo !== 'object' || logo === null || !('name' in logo) || typeof logo.name !== 'string') return null
  if ('data' in logo && typeof logo.data === 'string' && /^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(logo.data)) {
    return { data: logo.data, name: logo.name }
  }
  if ('svg' in logo && typeof logo.svg === 'string') {
    try {
      return { svg: sanitizeSvgLogo(logo.svg), name: logo.name }
    } catch {
      return null
    }
  }
  return null
}

export async function loadImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

export async function readLogo(file: File): Promise<Logo> {
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)
  if (isSvg) {
    if (file.size > svgLogoByteLimit) throw new Error('Das SVG-Logo darf höchstens 1 MB groß sein.')
    return { svg: sanitizeSvgLogo(await file.text()), name: file.name }
  }
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Wähle ein Logo im PNG-, JPEG-, WebP- oder SVG-Format.')
  }
  if (file.size > 10 * 1024 * 1024) throw new Error('Das Logo darf höchstens 10 MB groß sein.')
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return { data: canvas.toDataURL('image/png'), name: file.name }
  } catch {
    throw new Error('Das Logo konnte nicht gelesen werden.')
  } finally {
    URL.revokeObjectURL(url)
  }
}
