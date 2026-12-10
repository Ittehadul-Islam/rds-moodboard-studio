import { writePsdUint8Array, type Layer, type Psd } from 'ag-psd'
import { postScriptName } from '../fonts'
import { hexToRgb01, type ExportItem, type ExportPage, type Raster, type Rect, type TextRun } from './types'

export interface PsdOptions { pxPerMm: number }

const solid = (w: number, h: number, hex: string): Uint8ClampedArray => {
  const { r, g, b } = hexToRgb01(hex)
  const d = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < d.length; i += 4) { d[i] = r * 255; d[i + 1] = g * 255; d[i + 2] = b * 255; d[i + 3] = 255 }
  return d
}

function pixelLayer(name: string, r: Raster, at: Rect, k: number, extra: Partial<Layer> = {}): Layer {
  const left = Math.round(at.x * k), top = Math.round(at.y * k)
  return { name, left, top, right: left + r.width, bottom: top + r.height, imageData: { data: r.rgba ?? new Uint8ClampedArray(r.width * r.height * 4), width: r.width, height: r.height }, ...extra }
}

function textLayer(run: TextRun, name: string, k: number): Layer {
  const t = (run.rotation * Math.PI) / 180
  const col = hexToRgb01(run.color)
  const base: Layer = run.raster && run.rasterRect ? pixelLayer(name, run.raster, run.rasterRect, k) : { name }
  return {
    ...base,
    opacity: run.opacity,
    text: {
      text: run.lines.map((l) => l.text).join('\n'),
      transform: [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), run.x * k, run.y * k],
      shapeType: 'box',
      boxBounds: [0, 0, run.w * k, run.h * k],
      style: {
        font: { name: postScriptName(run.font, run.bold, run.italic) },
        fontSize: run.size * k,
        autoLeading: false,
        leading: run.size * run.lineHeight * k,
        tracking: run.size > 0 ? Math.round((run.letterSpacing / run.size) * 1000) : 0,
        fillColor: { r: col.r * 255, g: col.g * 255, b: col.b * 255 }
      },
      paragraphStyle: { justification: run.align }
    }
  }
}

function itemLayers(it: ExportItem, k: number): Layer[] {
  const out: Layer[] = []
  if (it.text) out.push(textLayer(it.text, it.name, k))
  else if (it.raster) out.push(pixelLayer(it.name, it.raster, it.rect, k))
  if (it.label) out.push(textLayer(it.label, `${it.name} – label`, k))
  return out
}

interface Folder { name: string; top: number; layers: { top: number; layer: Layer }[]; sub: Map<string, Folder> }
const toLayer = (f: Folder): Layer => ({
  name: f.name, opened: true,
  children: [...f.layers.map((l) => ({ top: l.top, layer: l.layer })), ...[...f.sub.values()].map((s) => ({ top: s.top, layer: toLayer(s) }))]
    .sort((a, b) => a.top - b.top).map((x) => x.layer)
})

/** Layered PSD: one layer per element (labels as their own text layers), folders per segment/category, bottom Background layer. */
export function buildPsdDoc(page: ExportPage, o: PsdOptions): Psd {
  const k = o.pxPerMm
  const W = Math.round(page.w * k), H = Math.round(page.h * k)
  const root: Folder = { name: '', top: -1, layers: [], sub: new Map() }
  page.items.forEach((it, i) => {
    let f = root
    for (const name of it.folder.length ? it.folder : ['Other']) {
      let next = f.sub.get(name)
      if (!next) { next = { name, top: i, layers: [], sub: new Map() }; f.sub.set(name, next) }
      next.top = Math.max(next.top, i)
      f = next
    }
    for (const l of itemLayers(it, k)) f.layers.push({ top: i, layer: l })
  })
  const groups = [...root.sub.values()].sort((a, b) => a.top - b.top).map(toLayer)
  const background: Layer = { name: 'Background', left: 0, top: 0, right: W, bottom: H, imageData: { data: solid(W, H, page.background), width: W, height: H } }
  const dpi = Math.round(k * 25.4)
  return {
    width: W, height: H,
    children: [background, ...groups],
    imageData: page.flat?.rgba ? { data: page.flat.rgba, width: W, height: H } : undefined,
    imageResources: { resolutionInfo: { horizontalResolution: dpi, horizontalResolutionUnit: 'PPI', widthUnit: 'Centimeters', verticalResolution: dpi, verticalResolutionUnit: 'PPI', heightUnit: 'Centimeters' } }
  }
}

export function buildPsd(page: ExportPage, o: PsdOptions): Uint8Array {
  return writePsdUint8Array(buildPsdDoc(page, o), { invalidateTextLayers: true, noBackground: false })
}

/** Names of every layer (depth-first) and the folder structure, for validation. */
export function psdOutline(layers: Layer[] | undefined, path: string[] = []): { layers: string[]; groups: string[] } {
  const out = { layers: [] as string[], groups: [] as string[] }
  for (const l of layers ?? []) {
    if (l.children) {
      const p = [...path, l.name ?? '']
      out.groups.push(p.join('/'))
      const sub = psdOutline(l.children, p)
      out.layers.push(...sub.layers); out.groups.push(...sub.groups)
    } else out.layers.push(l.name ?? '')
  }
  return out
}
