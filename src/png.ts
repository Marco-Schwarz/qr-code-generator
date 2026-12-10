// pHYs stores the square pixel density in pixels per metre.
export async function setPngPrintSize(blob: Blob, pixels: number, millimetres: number) {
  const buffer = await blob.arrayBuffer()
  const png = new DataView(buffer)
  const chunk = new Uint8Array(21)
  const fields = new DataView(chunk.buffer)
  const density = Math.round(pixels * 1000 / millimetres)
  fields.setUint32(0, 9)
  fields.setUint32(4, 0x70485973) // pHYs
  fields.setUint32(8, density)
  fields.setUint32(12, density)
  chunk[16] = 1 // Metre
  let crc = 0xffffffff
  for (const byte of chunk.subarray(4, 17)) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
    }
  }
  fields.setUint32(17, crc ^ 0xffffffff)

  const afterHeader = 33 // PNG signature and IHDR
  for (let offset = afterHeader; offset + 12 <= buffer.byteLength;) {
    const type = png.getUint32(offset + 4)
    const end = offset + 12 + png.getUint32(offset)
    if (type === 0x70485973) {
      return new Blob([buffer.slice(0, offset), chunk, buffer.slice(end)], { type: 'image/png' })
    }
    if (type === 0x49444154) break // IDAT
    offset = end
  }
  return new Blob([buffer.slice(0, afterHeader), chunk, buffer.slice(afterHeader)], { type: 'image/png' })
}
