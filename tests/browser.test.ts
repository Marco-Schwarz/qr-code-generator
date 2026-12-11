import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import type { Browser, Download, Page } from 'playwright-core'
import { createServer, preview } from 'vite'

let server: { close: () => Promise<void> } | undefined
let browser: Browser
let url: string

before(async () => {
  const options = { host: '127.0.0.1', port: 0 }
  if (process.env.QR_TEST_PREVIEW === '1') {
    const previewServer = await preview({ preview: options, logLevel: 'error' })
    server = previewServer
    url = previewServer.resolvedUrls.local[0]
    assert.equal(new URL(url).pathname, '/qr-code-generator/')
  } else {
    const devServer = await createServer({ server: options, logLevel: 'error' })
    server = devServer
    await devServer.listen()
    url = devServer.resolvedUrls?.local[0] ?? ''
  }
  assert(url)
  const executablePath = process.env.QR_TEST_CHROMIUM
  const channel = process.env.CI || executablePath ? undefined : 'chrome'
  browser = await chromium.launch({ executablePath, channel })
})

after(async () => {
  await browser?.close()
  await server?.close()
})

async function downloadedFile(download: Download) {
  const path = await download.path()
  assert(path)
  return readFile(path)
}

async function downloadFormat(page: Page, format: 'PNG' | 'SVG') {
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: format, exact: true }).click(),
  ])
  return downloadedFile(download)
}

test('Unicode, lokale Speicherung, Zurücksetzen und mobile Ansicht', async () => {
  const page = await browser.newPage({ viewport: { width: 1160, height: 900 } })
  try {
    const external: string[] = []
    await page.route('**/*', (route) => {
      const request = route.request().url()
      if (request.startsWith(url)) return route.continue()
      external.push(request)
      return route.abort()
    })
    await page.goto(url)
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()
    const content = page.getByLabel('URL oder Freitext')
    const text = 'Grüße aus Köln – QR-Code für ☕ und 🍰'
    await content.fill(text)
    await page.getByRole('radio', { name: 'Punkte' }).check()
    await page.getByLabel('Äußere Eckform').selectOption('extra-rounded')
    await page.getByLabel('Innere Eckform').selectOption('dot')
    await page.getByLabel('Äußere Eckfarbe', { exact: true }).fill('#10204F')
    await page.getByLabel('Innere Eckfarbe', { exact: true }).fill('#161B3D')
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()
    await page.reload()
    assert.equal(await content.inputValue(), text)
    assert.equal(await page.getByLabel('Äußere Eckform').inputValue(), 'extra-rounded')
    assert.equal(await page.getByLabel('Innere Eckfarbe', { exact: true }).inputValue(), '#161B3D')
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()

    await content.fill('')
    await page.getByText('Gib eine URL oder einen Text ein.').waitFor()
    assert(await page.getByRole('button', { name: 'PNG' }).isDisabled())
    await content.fill('x'.repeat(3000))
    await page.getByText('Der Inhalt ist zu lang für einen einzelnen QR-Code.').waitFor()
    await page.getByRole('button', { name: 'Zurücksetzen' }).click()
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()
    assert.equal(await content.inputValue(), 'https://example.com')
    assert(await page.getByRole('radio', { name: 'Quadratisch' }).isChecked())

    await page.setViewportSize({ width: 320, height: 760 })
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    assert(fits)
    assert.deepEqual(external, [])
  } finally {
    await page.close()
  }
})

test('Transparenter SVG- und 4096-Pixel-PNG-Export aus der Vorschau mit eingebettetem Logo', async () => {
  const page = await browser.newPage()
  try {
    page.setDefaultTimeout(7000)
    await page.goto(url)
    await page.getByRole('switch', { name: 'Transparenter Hintergrund' }).check()
    await page.getByText('Ausgabe & Scanbarkeit', { exact: true }).click()
    await page.getByLabel('Auflösung (px je Seite)').fill('4096')
    await page.getByLabel('Druckgröße (mm je Seite)').fill('150')
    await page.getByLabel('Fehlerkorrektur').selectOption('H')
    await page.getByText('Logo', { exact: true }).click()
    const data = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 32
      const context = canvas.getContext('2d')!
      context.fillStyle = '#426ff0'
      context.fillRect(0, 0, 32, 32)
      return canvas.toDataURL('image/png').split(',')[1]
    })
    await page.locator('input[type=file]').setInputFiles({
      name: 'lokales-logo.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64'),
    })
    await page.getByText('lokales-logo.png').waitFor()
    await page.getByLabel('Logogröße', { exact: true }).press('ArrowLeft')
    await page.getByLabel('Logoabstand', { exact: true }).press('ArrowRight')
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()
    assert.equal(await page.locator('.checkerboard img').count(), 1)

    const [svgDownload] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: 'SVG', exact: true }).click(),
    ])
    const svg = (await downloadedFile(svgDownload)).toString()
    assert.match(svg, /<image [^>]+href="data:image\/png;base64,/)
    assert.match(svg, /width="150mm" height="150mm"/)
    const preview = await page.getByAltText('Vorschau des generierten QR-Codes').getAttribute('src')
    assert(preview)
    assert.equal(await page.evaluate(async (source) => (await fetch(source)).text(), preview), svg)

    const [pngDownload] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: 'PNG', exact: true }).click(),
    ])
    const png = await downloadedFile(pngDownload)
    assert.equal(png.readUInt32BE(16), 4096)
    assert.equal(png.readUInt32BE(20), 4096)
    const density = png.indexOf('pHYs')
    assert(density > 0)
    assert.equal(png.readUInt32BE(density + 4), Math.round(4096 * 1000 / 150))

    const pixels = await page.evaluate(async ({ pngData, svgSource }) => {
      const sample = async (source: string) => {
        const image = new Image()
        image.src = source
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 4096
        const context = canvas.getContext('2d', { willReadFrequently: true })!
        context.drawImage(image, 0, 0, 4096, 4096)
        const coordinates = [[0, 0], [2048, 2048], [650, 650], [1050, 850], [2600, 1800]]
        return coordinates.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data])
      }
      return { png: await sample(`data:image/png;base64,${pngData}`), svg: await sample(svgSource) }
    }, { pngData: png.toString('base64'), svgSource: preview })
    assert.deepEqual(pixels.png, pixels.svg)
    assert.equal(pixels.png[0][3], 0)
    assert.deepEqual(pixels.png[1], [66, 111, 240, 255])
  } finally {
    await page.close()
  }
})

test('SVG-Logo bleibt nach Bereinigung und Wiederherstellung ein transparentes Vektorlogo', async () => {
  const page = await browser.newPage()
  page.setDefaultTimeout(7000)
  try {
    const external: string[] = []
    await page.route('https://svg-test.invalid/**', (route) => {
      external.push(route.request().url())
      return route.abort()
    })
    await page.goto(url)
    await page.getByRole('switch', { name: 'Transparenter Hintergrund' }).check()
    await page.getByText('Ausgabe & Scanbarkeit', { exact: true }).click()
    await page.getByLabel('Auflösung (px je Seite)').fill('2048')
    await page.getByLabel('Fehlerkorrektur').selectOption('H')
    await page.getByText('Logo', { exact: true }).click()
    const input = page.locator('input[type=file]')
    await input.setInputFiles({
      name: 'kaputt.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg><path></svg>'),
    })
    await page.getByText('Das SVG-Logo ist ungültig oder enthält keine unterstützten Vektorformen.').waitFor()
    await input.setInputFiles({
      name: 'vektor.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(`<?xml-stylesheet href="https://svg-test.invalid/stylesheet"?>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40"
          onload="window.logoRan=true" xml:base="https://svg-test.invalid/">
          <style>@import url(https://svg-test.invalid/css);</style>
          <script>window.logoRan=true</script>
          <foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" src="https://svg-test.invalid/frame"/></foreignObject>
          <image href="https://svg-test.invalid/image" width="1" height="1"/>
          <animate attributeName="href" to="https://svg-test.invalid/animation"/>
          <defs><linearGradient id="brand"><stop offset="0" stop-color="#426ff0"/>
            <stop offset="1" stop-color="#426ff0"/></linearGradient></defs>
          <path style="fill:url(#brand); stroke:url(https://svg-test.invalid/paint)" d="M0 0h80v40H0z"
            onclick="window.logoRan=true"/>
        </svg>`),
    })
    await page.getByText('vektor.svg', { exact: true }).waitFor()
    await page.getByLabel('Logogröße', { exact: true }).press('ArrowLeft')
    await page.getByLabel('Logoabstand', { exact: true }).press('ArrowRight')
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()
    await page.reload()
    await page.getByText('Logo', { exact: true }).click()
    await page.getByText('vektor.svg', { exact: true }).waitFor()
    assert.equal(await page.getByLabel('Logogröße', { exact: true }).inputValue(), '23')
    assert.equal(await page.getByLabel('Logoabstand', { exact: true }).inputValue(), '0.75')
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()
    const preview = await page.getByAltText('Vorschau des generierten QR-Codes').getAttribute('src')
    assert(preview)

    const svg = (await downloadFormat(page, 'SVG')).toString()
    assert.equal(await page.evaluate(async (source) => (await fetch(source)).text(), preview), svg)
    assert.match(svg, /<linearGradient id="qr-logo-\d+"/)
    assert.match(svg, /<path[^>]+fill="url\(#qr-logo-\d+\)"/)
    assert.doesNotMatch(svg, /<script|<style|<animate|<foreignObject|<image|onload=|onclick=|xml:base|svg-test\.invalid/)
    const shape = await page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
      const logo = doc.querySelector('svg svg')
      return [Number(logo?.getAttribute('width')), Number(logo?.getAttribute('height'))]
    }, svg)
    assert.equal(shape[0] / shape[1], 2)

    const png = await downloadFormat(page, 'PNG')
    assert.equal(png.readUInt32BE(16), 2048)
    const pixels = await page.evaluate(async (data) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 2048
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      return [[0, 0], [1024, 1024], [1024, 1200]].map(([x, y]) => [...context.getImageData(x, y, 1, 1).data])
    }, png.toString('base64'))
    assert.deepEqual(pixels[0], [0, 0, 0, 0])
    assert.deepEqual(pixels[2], [0, 0, 0, 0])
    assert.equal(pixels[1][3], 255)
    assert([66, 111, 240].every((channel, index) => Math.abs(pixels[1][index] - channel) <= 1))
    assert.deepEqual(external, [])
  } finally {
    await page.close()
  }
})

test('Prüfhintergrund beeinflusst Scan und Kontrast, die Exportdateien bleiben identisch', async () => {
  const page = await browser.newPage()
  page.setDefaultTimeout(7000)
  try {
    await page.goto(url)
    for (const label of ['Vordergrund', 'Äußere Eckfarbe', 'Innere Eckfarbe']) {
      await page.getByLabel(label, { exact: true }).fill('#000000')
    }
    const transparency = page.getByRole('switch', { name: 'Transparenter Hintergrund' })
    await transparency.check()
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()
    assert.equal(await page.locator('.checkerboard img').count(), 1)
    const originalSvg = await downloadFormat(page, 'SVG')
    const originalPng = await downloadFormat(page, 'PNG')
    const preview = page.getByAltText('Vorschau des generierten QR-Codes')
    const source = await preview.getAttribute('src')

    await page.getByRole('button', { name: 'Schwarz', exact: true }).click()
    await page.getByText('Lokal nicht lesbar', { exact: true }).waitFor()
    await page.getByText('Geringer Kontrast zwischen QR-Code und Hintergrund.', { exact: true }).waitFor()
    assert.match(await page.locator('.scan-reference').innerText(), /Weiß\s+Lesbar\s+Schwarz\s+Nicht lesbar · geringer Kontrast/)
    assert.equal(await page.locator('.qr-tile').evaluate((tile) => getComputedStyle(tile).backgroundColor), 'rgb(0, 0, 0)')
    assert.equal(await preview.getAttribute('src'), source)

    await page.getByRole('button', { name: 'Weiß', exact: true }).click()
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()
    await page.getByLabel('Individuelle Prüffarbe auswählen', { exact: true }).fill('#000040')
    await page.getByText('Prüfhintergrund #000040', { exact: true }).waitFor()
    await page.getByText('Geringer Kontrast zwischen QR-Code und Hintergrund.', { exact: true }).waitFor()
    const color = page.getByLabel('Individuelle Prüffarbe', { exact: true })
    await color.fill('#C4EDFF')
    await page.getByText('Prüfhintergrund #C4EDFF', { exact: true }).waitFor()
    await page.getByText('Lokal lesbar', { exact: true }).waitFor()
    assert.equal(await page.locator('.qr-tile').evaluate((tile) => getComputedStyle(tile).backgroundColor), 'rgb(196, 237, 255)')
    assert.deepEqual(await downloadFormat(page, 'SVG'), originalSvg)
    assert.deepEqual(await downloadFormat(page, 'PNG'), originalPng)

    await page.reload()
    await page.getByText('Prüfhintergrund #C4EDFF', { exact: true }).waitFor()
    assert.equal(await color.inputValue(), '#C4EDFF')
    await page.getByRole('button', { name: 'Zurücksetzen' }).click()
    await transparency.check()
    assert.equal(await page.getByRole('button', { name: 'Schachbrett' }).getAttribute('aria-pressed'), 'true')
    assert.equal(await color.inputValue(), '#FFFFFF')
  } finally {
    await page.close()
  }
})

test('Warnungen für Kontrast, Rand und Logo', async () => {
  const page = await browser.newPage()
  try {
    page.setDefaultTimeout(7000)
    await page.goto(url)
    await page.getByLabel('Vordergrund', { exact: true }).fill('#FFFFFF')
    await page.getByText('Geringer Kontrast zwischen QR-Code und Hintergrund.').waitFor()
    await page.getByText('Lokal nicht lesbar', { exact: true }).waitFor()
    await page.getByText('Ausgabe & Scanbarkeit', { exact: true }).click()
    await page.getByLabel('Außenrand', { exact: true }).press('Home')
    await page.getByText('Für zuverlässiges Scannen sind mindestens vier Module Außenrand empfohlen.').waitFor()
    await page.getByText('Logo', { exact: true }).click()
    await page.locator('input[type=file]').setInputFiles({
      name: 'falsches-format.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF'),
    })
    await page.getByText('Wähle ein Logo im PNG-, JPEG-, WebP- oder SVG-Format.').waitFor()
    await page.locator('input[type=file]').setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=', 'base64'),
    })
    await page.getByText('logo.png', { exact: true }).waitFor()
    await page.getByLabel('Logogröße', { exact: true }).press('End')
    await page.getByText('Ein großes Logo kann zu viele Module verdecken.').waitFor()
    await page.getByRole('button', { name: 'Logo entfernen' }).click()
    assert.equal(await page.getByText('Ein großes Logo kann zu viele Module verdecken.').count(), 0)
  } finally {
    await page.close()
  }
})
