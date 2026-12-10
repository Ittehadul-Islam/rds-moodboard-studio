import { PDFDocument } from 'pdf-lib'
import { readPsd } from 'ag-psd'
import JSZip from 'jszip'
import { A3_MM } from '../units'
import { MM_TO_PT } from './types'
import { psdOutline } from './psd'

export interface Check { name: string; ok: boolean; detail: string }
export interface ValidationReport { ok: boolean; checks: Check[] }
const report = (checks: Check[]): ValidationReport => ({ ok: checks.every((c) => c.ok), checks })
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol

const A3_PT = { short: A3_MM.w * MM_TO_PT, long: A3_MM.h * MM_TO_PT }

export async function validatePdf(bytes: Uint8Array, expect: { pages: number }): Promise<ValidationReport> {
  try {
    const doc = await PDFDocument.load(bytes)
    const sizes = doc.getPages().map((p) => p.getSize())
    const a3 = sizes.every((s) => near(Math.min(s.width, s.height), A3_PT.short, 0.5) && near(Math.max(s.width, s.height), A3_PT.long, 0.5))
    return report([
      { name: 'opens', ok: true, detail: `PDF ${doc.getPageCount()} page(s)` },
      { name: 'page count', ok: sizes.length === expect.pages, detail: `${sizes.length} / ${expect.pages}` },
      { name: 'A3 page size', ok: a3, detail: sizes.map((s) => `${(s.width / MM_TO_PT).toFixed(1)}×${(s.height / MM_TO_PT).toFixed(1)} mm`).join(', ') }
    ])
  } catch (e) { return report([{ name: 'opens', ok: false, detail: (e as Error).message }]) }
}

/** Pixel size from a PNG (IHDR) or JPEG (SOFn) header. */
export function imageSize(b: Uint8Array): { type: 'png' | 'jpeg'; width: number; height: number } | null {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
    return { type: 'png', width: v.getUint32(16), height: v.getUint32(20) }
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue }
      const m = b[i + 1]!
      const len = (b[i + 2]! << 8) | b[i + 3]!
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: 'jpeg', height: (b[i + 5]! << 8) | b[i + 6]!, width: (b[i + 7]! << 8) | b[i + 8]! }
      i += 2 + len
    }
  }
  return null
}

export function validateRaster(bytes: Uint8Array, expect: { type: 'png' | 'jpeg'; width: number; height: number }): ValidationReport {
  const s = imageSize(bytes)
  if (!s) return report([{ name: 'opens', ok: false, detail: 'not a PNG/JPEG file' }])
  return report([
    { name: 'format', ok: s.type === expect.type, detail: s.type.toUpperCase() },
    { name: 'pixel size', ok: s.width === expect.width && s.height === expect.height, detail: `${s.width}×${s.height} (expected ${expect.width}×${expect.height})` }
  ])
}

export function validatePsd(bytes: Uint8Array, expect: { width: number; height: number; layers: string[]; groups: string[] }): ValidationReport {
  try {
    const psd = readPsd(bytes, { skipLayerImageData: true, skipCompositeImageData: true, skipThumbnail: true, useImageData: true })
    const o = psdOutline(psd.children)
    const sameLayers = o.layers.length === expect.layers.length && expect.layers.every((n) => o.layers.includes(n))
    const sameGroups = expect.groups.every((g) => o.groups.includes(g))
    const count = (ls: typeof psd.children): number => (ls ?? []).reduce((n, l) => n + (l.text ? 1 : 0) + count(l.children), 0)
    const texts = count(psd.children)
    return report([
      { name: 'opens', ok: true, detail: 'PSD re-read with ag-psd' },
      { name: 'canvas size', ok: psd.width === expect.width && psd.height === expect.height, detail: `${psd.width}×${psd.height}` },
      { name: 'layers', ok: sameLayers, detail: `${o.layers.length} layers (expected ${expect.layers.length}), ${texts} editable text` },
      { name: 'groups', ok: sameGroups, detail: o.groups.join(', ') }
    ])
  } catch (e) { return report([{ name: 'opens', ok: false, detail: (e as Error).message }]) }
}

export async function validatePptx(bytes: Uint8Array, expect: { slides: number; objects: number[]; widthMm: number; heightMm: number }): Promise<ValidationReport> {
  try {
    const zip = await JSZip.loadAsync(bytes)
    const pres = await zip.file('ppt/presentation.xml')?.async('string')
    if (!pres) throw new Error('presentation.xml missing')
    const m = /<p:sldSz[^>]*cx="(\d+)"[^>]*cy="(\d+)"/.exec(pres)
    const cx = Number(m?.[1] ?? 0), cy = Number(m?.[2] ?? 0)
    const emu = (mm: number): number => Math.round(mm * 36000)
    const counts: number[] = []
    for (let i = 1; i <= expect.slides; i++) {
      const xml = (await zip.file(`ppt/slides/slide${i}.xml`)?.async('string')) ?? ''
      counts.push((xml.match(/<p:sp>/g) ?? []).length + (xml.match(/<p:pic>/g) ?? []).length + (xml.match(/<p:cxnSp>/g) ?? []).length)
    }
    return report([
      { name: 'opens', ok: true, detail: 'PPTX unzipped' },
      { name: 'slide size', ok: near(cx, emu(expect.widthMm), 400) && near(cy, emu(expect.heightMm), 400), detail: `${(cx / 36000).toFixed(1)}×${(cy / 36000).toFixed(1)} mm` },
      { name: 'objects', ok: counts.every((c, i) => c === expect.objects[i]), detail: counts.map((c, i) => `${c}/${expect.objects[i]}`).join(', ') }
    ])
  } catch (e) { return report([{ name: 'opens', ok: false, detail: (e as Error).message }]) }
}
