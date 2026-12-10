import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { readPsd } from 'ag-psd'
import { PDFDict, PDFDocument } from 'pdf-lib'
import { buildPdf } from '@shared/export/pdf'
import { buildPsd, buildPsdDoc } from '@shared/export/psd'
import { buildPptx, expectedPptxObjects } from '@shared/export/pptx'
import { imageSize, validatePdf, validatePptx, validatePsd, validateRaster } from '@shared/export/validate'
import { safeFileName, type ExportItem, type ExportPage, type Raster, type TextRun } from '@shared/export/types'
import { ALL_FONT_FILES, fontFile, needsShaping, postScriptName } from '@shared/fonts'
import { pagePixels } from '@shared/units'

const FONT_DIR = path.join(process.cwd(), 'src/renderer/assets/fonts')
const loadFont = async (f: string): Promise<Uint8Array> => new Uint8Array(fs.readFileSync(path.join(FONT_DIR, f)))

function crc32(buf: Buffer): number { let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)) } return ~c >>> 0 }
function png(w: number, h: number, rgba: [number, number, number, number]): Raster {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(rgba, y * (w * 4 + 1) + 1 + x * 4)
  const chunk = (t: string, d: Buffer): Buffer => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  const file = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
  const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < data.length; i += 4) data.set(rgba, i)
  return { width: w, height: h, png: new Uint8Array(file), rgba: data }
}
const run = (p: Partial<TextRun> & { lines: TextRun['lines'] }): TextRun => ({
  id: 't', name: 'Title', role: 'text', font: 'Playfair Display', bold: true, italic: false, size: 12, color: '#1d1b19', opacity: 1, align: 'left',
  letterSpacing: 0.5, lineHeight: 1.2, baseline: 10, x: 20, y: 20, w: 150, h: 30, rotation: 0, ...p
})
const K = 2 // px per mm in tests (keeps buffers small)

function samplePage(): ExportPage {
  const items: ExportItem[] = [
    { id: 'a', name: 'Calacatta Marble', segment: 'materials', kind: 'image', folder: ['Materials', 'Marble'], rect: { x: 20, y: 60, w: 45, h: 45 }, raster: png(90, 90, [230, 225, 215, 255]),
      label: run({ id: 'a-l', name: 'label', role: 'label', font: 'Montserrat', bold: false, size: 2.6, lines: [{ text: 'CALACATTA MARBLE', width: 30 }], x: 12.5, y: 106, w: 60, h: 4, align: 'center' }) },
    { id: 'b', name: 'Sofa', segment: 'furniture', kind: 'image', folder: ['Furniture'], rect: { x: 80, y: 60, w: 70, h: 40 }, raster: png(140, 80, [31, 77, 58, 255]) },
    { id: 'c', name: 'Title', segment: 'text', kind: 'text', folder: ['Text'], rect: { x: 20, y: 20, w: 150, h: 30 }, raster: png(300, 60, [0, 0, 0, 0]), text: run({ lines: [{ text: 'ART DECO', width: 60 }, { text: 'Living Room', width: 70 }], rotation: 5 }) },
    { id: 'd', name: 'বসার ঘর', segment: 'text', kind: 'text', folder: ['Text'], rect: { x: 20, y: 120, w: 80, h: 12 }, text: run({ font: 'Montserrat', bold: false, lines: [{ text: 'বসার ঘর', width: 30 }], x: 20, y: 120, raster: png(160, 24, [0, 0, 0, 255]), rasterRect: { x: 20, y: 120, w: 80, h: 12 } }) },
    { id: 'e', name: '#1F4D3A', segment: 'palette', kind: 'swatch', folder: ['Palette'], rect: { x: 20, y: 150, w: 15, h: 15 }, raster: png(30, 30, [31, 77, 58, 255]),
      vector: { shape: 'ellipse', fill: '#1f4d3a', stroke: '', strokeWidth: 0, radius: 0, x: 20, y: 150, w: 15, h: 15, rotation: 0, opacity: 1 }, swatch: { color: '#1f4d3a', name: 'Deep Green', showHex: true },
      label: run({ id: 'e-l', name: 'label', role: 'label', font: 'Montserrat', bold: false, size: 2.5, lines: [{ text: 'Deep Green', width: 12 }, { text: '#1F4D3A', width: 11 }], x: 16, y: 166, w: 23, h: 8, align: 'center' }) },
    { id: 'f', name: 'Rule', segment: 'ornament', kind: 'shape', folder: ['Ornaments'], rect: { x: 20, y: 180, w: 200, h: 1 }, raster: png(400, 2, [168, 131, 79, 255]),
      vector: { shape: 'line', fill: '#a8834f', stroke: '', strokeWidth: 0, radius: 0, x: 20, y: 180, w: 200, h: 0.3, rotation: 0, opacity: 1 } }
  ]
  return { name: 'Living — v1', w: 297, h: 420, background: '#f3ede2', items, flat: { width: 594, height: 840, rgba: new Uint8ClampedArray(594 * 840 * 4) } }
}

describe('fonts for export', () => {
  it('every referenced font file ships', () => {
    for (const f of ALL_FONT_FILES) expect(fs.existsSync(path.join(FONT_DIR, f)), f).toBe(true)
    expect(fontFile('Montserrat', true, false)).toBe('Montserrat_600SemiBold.ttf')
    expect(fontFile('Unknown', false, true)).toBe('Montserrat_400Regular_Italic.ttf')
    expect(postScriptName('Playfair Display', true, true)).toBe('PlayfairDisplay-SemiBoldItalic')
    expect(postScriptName('Great Vibes', true, false)).toBe('GreatVibes-Regular')
    expect(postScriptName('Montserrat', false, true)).toBe('Montserrat-Italic')
    expect(needsShaping('বসার ঘর')).toBe(true); expect(needsShaping('Living')).toBe(false)
  })
  it('safe file names', () => {
    expect(safeFileName('Gulshan: Living / v1?')).toBe('Gulshan Living v1')
    expect(safeFileName('  ')).toBe('Moodboard')
  })
})

describe('PDF builder', () => {
  it('builds a valid multi-page A3 PDF with embedded fonts', async () => {
    const p = samplePage()
    const land = { ...samplePage(), w: 420, h: 297 }
    let progress = 0
    const bytes = await buildPdf([p, land], loadFont, { title: 'Test', author: 'RDS', onProgress: (d) => { progress = d } })
    expect(progress).toBe(p.items.length * 2)
    const v = await validatePdf(bytes, { pages: 2 })
    expect(v.ok, JSON.stringify(v)).toBe(true)
    const doc = await PDFDocument.load(bytes)
    const keys = doc.context.enumerateIndirectObjects().map(([, o]) => (o instanceof PDFDict ? o.keys().map((k) => k.asString()).join(',') : ''))
    expect(keys.some((k) => k.includes('/FontFile2'))).toBe(true) // TrueType embedded
    expect((await validatePdf(bytes, { pages: 3 })).ok).toBe(false)
    expect((await validatePdf(new Uint8Array([1, 2, 3]), { pages: 1 })).ok).toBe(false)
  })
})

describe('PSD builder', () => {
  it('writes one layer per element, labels as text layers, folders per segment/category', () => {
    const p = samplePage()
    const doc = buildPsdDoc(p, { pxPerMm: K })
    expect(doc.width).toBe(594); expect(doc.height).toBe(840)
    const names = (doc.children ?? []).map((l) => l.name)
    expect(names[0]).toBe('Background')
    // folder order follows z-order of each folder's top-most item (bottom first)
    expect(names.slice(1)).toEqual(['Materials', 'Furniture', 'Text', 'Palette', 'Ornaments'])
    const bytes = buildPsd(p, { pxPerMm: K })
    const layers = ['Background', 'Calacatta Marble', 'Calacatta Marble – label', 'Sofa', 'Title', 'বসার ঘর', '#1F4D3A', '#1F4D3A – label', 'Rule']
    const v = validatePsd(bytes, { width: 594, height: 840, layers, groups: ['Materials', 'Materials/Marble', 'Furniture', 'Text', 'Palette'] })
    expect(v.ok, JSON.stringify(v)).toBe(true)
    const back = readPsd(bytes, { skipLayerImageData: true, skipCompositeImageData: true, skipThumbnail: true })
    const text = back.children!.find((l) => l.name === 'Text')!.children!.find((l) => l.name === 'Title')!
    expect(text.text?.text).toBe('ART DECO\nLiving Room')
    expect(text.text?.style?.font?.name).toBe('PlayfairDisplay-SemiBold')
    expect(validatePsd(bytes, { width: 594, height: 840, layers: ['x'], groups: [] }).ok).toBe(false)
    expect(validatePsd(new Uint8Array(10), { width: 1, height: 1, layers: [], groups: [] }).ok).toBe(false)
  })
})

describe('PPTX builder', () => {
  it('A3 slides with native objects', async () => {
    const p = samplePage()
    const bytes = await buildPptx([p, p], { title: 'T', author: 'RDS' })
    const n = expectedPptxObjects(p)
    expect(n).toBe(8) // 6 items + 2 labels
    const v = await validatePptx(bytes, { slides: 2, objects: [n, n], widthMm: 297, heightMm: 420 })
    expect(v.ok, JSON.stringify(v)).toBe(true)
    expect((await validatePptx(bytes, { slides: 1, objects: [n + 1], widthMm: 297, heightMm: 420 })).ok).toBe(false)
    expect((await validatePptx(new Uint8Array(5), { slides: 1, objects: [0], widthMm: 297, heightMm: 420 })).ok).toBe(false)
  })
})

describe('raster validation', () => {
  it('reads PNG and JPEG headers', () => {
    const p = png(7, 5, [1, 2, 3, 255]).png!
    expect(imageSize(p)).toEqual({ type: 'png', width: 7, height: 5 })
    const jpg = new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'tests/fixtures/oak-floor.jpg')))
    const s = imageSize(jpg)!
    expect(s.type).toBe('jpeg'); expect(s.width).toBeGreaterThan(0)
    expect(validateRaster(p, { type: 'png', width: 7, height: 5 }).ok).toBe(true)
    expect(validateRaster(p, { type: 'jpeg', width: 7, height: 5 }).ok).toBe(false)
    expect(validateRaster(new Uint8Array(4), { type: 'png', width: 1, height: 1 }).ok).toBe(false)
    expect(pagePixels('portrait')).toEqual({ w: 3508, h: 4961 })
  })
})
