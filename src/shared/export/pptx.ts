import PptxGenJS from 'pptxgenjs'
import { SEGMENT_LABEL } from '../scene'
import { MM_TO_IN, MM_TO_PT, type ExportItem, type ExportPage, type TextRun } from './types'

const hex = (c: string): string => (/^#?([0-9a-f]{6})/i.exec(c)?.[1] ?? '000000').toUpperCase()
const b64 = (u8: Uint8Array): string => {
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000))
  return btoa(s)
}
/** Konva rotates about the box origin; PowerPoint about the centre → shift the box. */
function rotatedBox(x: number, y: number, w: number, h: number, deg: number): { x: number; y: number } {
  const t = (deg * Math.PI) / 180
  const cx = x + (w / 2) * Math.cos(t) - (h / 2) * Math.sin(t), cy = y + (w / 2) * Math.sin(t) + (h / 2) * Math.cos(t)
  return { x: cx - w / 2, y: cy - h / 2 }
}
const objName = (it: ExportItem, suffix = ''): string => `${it.folder.join(' / ') || SEGMENT_LABEL[it.segment]} · ${it.name}${suffix}`

function addRun(slide: PptxGenJS.Slide, r: TextRun, name: string): void {
  const p = rotatedBox(r.x, r.y, r.w, r.h, r.rotation)
  const slack = r.w * 0.03 // PowerPoint's metrics differ slightly; avoid re-wrapping a fitted line
  slide.addText(r.lines.map((l) => l.text).join('\n'), {
    x: (p.x - slack / 2) * MM_TO_IN, y: p.y * MM_TO_IN, w: (r.w + slack) * MM_TO_IN, h: Math.max(r.h, r.lines.length * r.size * r.lineHeight) * MM_TO_IN,
    fontFace: r.font, fontSize: Math.max(1, r.size * MM_TO_PT), bold: r.bold, italic: r.italic, color: hex(r.color), align: r.align, valign: 'top',
    charSpacing: r.letterSpacing * MM_TO_PT, lineSpacingMultiple: r.lineHeight, margin: 0, rotate: r.rotation, fit: 'none',
    transparency: Math.round((1 - r.opacity) * 100), objectName: name
  })
}

/** Native, editable PPTX: text boxes, shapes and palette swatches as PowerPoint objects; images as pictures. One slide per page. */
export async function buildPptx(pages: ExportPage[], opts: { title?: string; author?: string } = {}): Promise<Uint8Array> {
  const pres = new PptxGenJS()
  const first = pages[0]!
  pres.defineLayout({ name: 'RDS_A3', width: first.w * MM_TO_IN, height: first.h * MM_TO_IN })
  pres.layout = 'RDS_A3'
  pres.title = opts.title ?? first.name; pres.company = 'RDS Moodboard Studio'
  if (opts.author) pres.author = opts.author
  for (const page of pages) {
    const slide = pres.addSlide()
    slide.background = { color: hex(page.background) }
    for (const it of page.items) {
      if (it.text) addRun(slide, it.text, objName(it))
      else if (it.vector) {
        const v = it.vector
        const p = rotatedBox(v.x, v.y, v.w, v.h, v.rotation)
        const type = v.shape === 'ellipse' ? pres.ShapeType.ellipse : v.shape === 'line' ? pres.ShapeType.line : v.radius > 0 ? pres.ShapeType.roundRect : pres.ShapeType.rect
        slide.addShape(type, {
          x: p.x * MM_TO_IN, y: p.y * MM_TO_IN, w: v.w * MM_TO_IN, h: (v.shape === 'line' ? 0 : v.h) * MM_TO_IN, rotate: v.rotation,
          fill: v.shape === 'line' || !v.fill ? undefined : { color: hex(v.fill), transparency: Math.round((1 - v.opacity) * 100) },
          line: v.shape === 'line' ? { color: hex(v.fill), width: Math.max(0.25, v.h * MM_TO_PT) } : v.stroke ? { color: hex(v.stroke), width: v.strokeWidth * MM_TO_PT } : undefined,
          rectRadius: v.radius > 0 ? Math.min(0.5, v.radius / Math.min(v.w, v.h)) : undefined,
          objectName: objName(it)
        })
      } else if (it.raster?.png || it.raster?.jpeg) {
        const isPng = !!it.raster.png
        slide.addImage({ data: `${isPng ? 'image/png' : 'image/jpeg'};base64,${b64((it.raster.png ?? it.raster.jpeg)!)}`, x: it.rect.x * MM_TO_IN, y: it.rect.y * MM_TO_IN, w: it.rect.w * MM_TO_IN, h: it.rect.h * MM_TO_IN, objectName: objName(it) })
      }
      if (it.label) addRun(slide, it.label, objName(it, ' – label'))
    }
  }
  return (await pres.write({ outputType: 'uint8array' })) as Uint8Array
}

/** Objects we expect on each slide (for validation). */
export const expectedPptxObjects = (page: ExportPage): number =>
  page.items.reduce((n, it) => n + (it.text || it.vector || it.raster?.png || it.raster?.jpeg ? 1 : 0) + (it.label ? 1 : 0), 0)
