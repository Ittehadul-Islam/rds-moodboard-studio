import { PDFDocument, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix, setCharacterSpacing, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { fontFile, needsShaping } from '../fonts'
import { MM_TO_PT, hexToRgb01, type ExportPage, type Raster, type Rect, type TextRun } from './types'

export type FontLoader = (file: string) => Promise<Uint8Array>
export interface PdfOptions { title?: string; author?: string; onProgress?: (done: number, total: number) => void }

/** A3 PDF: vector background and text (fonts embedded whole — pdf-lib subsetting dropped glyphs, D-27), 300 DPI images. */
export async function buildPdf(pages: ExportPage[], loadFont: FontLoader, opts: PdfOptions = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle(opts.title ?? pages[0]?.name ?? 'Moodboard'); doc.setCreator('RDS Moodboard Studio'); doc.setProducer('RDS Moodboard Studio')
  if (opts.author) doc.setAuthor(opts.author)
  const fonts = new Map<string, Promise<{ font: PDFFont; chars: Set<number> }>>()
  const font = (r: TextRun): Promise<{ font: PDFFont; chars: Set<number> }> => {
    const f = fontFile(r.font, r.bold, r.italic)
    if (!fonts.has(f)) fonts.set(f, loadFont(f).then(async (bytes) => { const font = await doc.embedFont(bytes, { subset: false }); return { font, chars: new Set(font.getCharacterSet()) } }))
    return fonts.get(f)!
  }
  const total = pages.reduce((n, p) => n + p.items.length, 0)
  let done = 0
  for (const p of pages) {
    const page = doc.addPage([p.w * MM_TO_PT, p.h * MM_TO_PT])
    const bg = hexToRgb01(p.background)
    page.drawRectangle({ x: 0, y: 0, width: page.getWidth(), height: page.getHeight(), color: rgb(bg.r, bg.g, bg.b) })
    for (const it of p.items) {
      if (it.text) await drawRun(doc, page, p.h, it.text, font)
      else if (it.raster) await drawRaster(doc, page, p.h, it.raster, it.rect)
      if (it.label) await drawRun(doc, page, p.h, it.label, font)
      opts.onProgress?.(++done, total)
    }
  }
  return doc.save()
}

async function embed(doc: PDFDocument, r: Raster): Promise<PDFImage | null> {
  if (r.jpeg) return doc.embedJpg(r.jpeg)
  if (r.png) return doc.embedPng(r.png)
  return null
}
async function drawRaster(doc: PDFDocument, page: PDFPage, H: number, r: Raster, at: Rect): Promise<void> {
  const img = await embed(doc, r)
  if (!img) return
  page.drawImage(img, { x: at.x * MM_TO_PT, y: (H - at.y - at.h) * MM_TO_PT, width: at.w * MM_TO_PT, height: at.h * MM_TO_PT })
}

async function drawRun(doc: PDFDocument, page: PDFPage, H: number, r: TextRun, getFont: (r: TextRun) => Promise<{ font: PDFFont; chars: Set<number> }>): Promise<void> {
  const all = r.lines.map((l) => l.text).join('')
  if (!all.trim()) return
  const { font, chars } = await getFont(r)
  const missing = [...all].some((ch) => ch !== ' ' && !chars.has(ch.codePointAt(0)!))
  if (needsShaping(all) || missing) {
    if (r.raster && r.rasterRect) await drawRaster(doc, page, H, r.raster, r.rasterRect)
    return
  }
  // local space: mm, origin at the box origin, y up, rotated like the canvas (clockwise degrees in y-down space)
  const t = (r.rotation * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), k = MM_TO_PT
  const col = hexToRgb01(r.color)
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(k * c, -k * s, k * s, k * c, k * r.x, k * (H - r.y)), setCharacterSpacing(r.letterSpacing))
  const lh = r.size * r.lineHeight
  r.lines.forEach((line, i) => {
    if (!line.text) return
    const x = r.align === 'center' ? (r.w - line.width) / 2 : r.align === 'right' ? r.w - line.width : 0
    page.drawText(line.text, { x, y: -(i * lh + r.baseline), size: r.size, font, color: rgb(col.r, col.g, col.b), opacity: r.opacity })
  })
  page.pushOperators(setCharacterSpacing(0), popGraphicsState())
}
