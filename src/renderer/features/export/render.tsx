import type Konva from 'konva'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Layer, Rect, Stage } from 'react-konva'
import type { BoardElement, Scene } from '@shared/scene'
import { SEGMENT_LABEL } from '@shared/scene'
import { assetUrl } from '@shared/library'
import { exportFolder } from '@shared/taxonomy'
import { pageSizeMm } from '@shared/units'
import type { ExportItem, ExportPage, Raster, Rect as R, TextRun } from '@shared/export/types'
import { useAssets } from '@renderer/stores/assetStore'
import { loadImage } from '@renderer/lib/images'
import { ensureFonts } from '@renderer/lib/fonts'
import { api } from '@renderer/lib/api'
import { ElementNode, RenderCtx } from '@renderer/features/editor/nodes'

export const EXPORT_DPI = 300
export const PX_PER_MM = EXPORT_DPI / 25.4
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0))
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()))

/** Make sure every asset the scene uses is in the cache and its original file is decoded. */
export async function preloadScene(scene: Scene): Promise<void> {
  await ensureFonts()
  const ids = [...new Set(scene.elements.flatMap((e) => (e.kind === 'image' ? [e.assetId] : [])))]
  const missing = ids.filter((id) => !useAssets.getState().byId[id])
  if (missing.length) useAssets.getState().put(await api('assets:getMany', missing))
  await Promise.all(ids.map((id) => { const a = useAssets.getState().byId[id]; return a ? loadImage(assetUrl(a)).catch(() => null) : null }))
}

export interface Mounted { stage: Konva.Stage; k: number; page: { w: number; h: number }; dispose: () => void }

/** Render a scene into a detached Konva stage at export resolution (mm × k = px). */
export async function mountScene(scene: Scene, k = PX_PER_MM): Promise<Mounted> {
  await preloadScene(scene)
  const page = pageSizeMm(scene.orientation)
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;overflow:hidden;pointer-events:none'
  document.body.appendChild(host)
  const root = createRoot(host)
  let stage: Konva.Stage | null = null
  flushSync(() => root.render(
    <RenderCtx.Provider value={{ full: true }}>
      <Stage ref={(s) => { stage = s }} width={1} height={1} scaleX={k} scaleY={k} listening={false}>
        <Layer listening={false}>
          <Rect name="page-bg" width={page.w} height={page.h} fill={scene.background} />
          {scene.elements.map((el) => <ElementNode key={el.id} el={el} draggable={false} />)}
        </Layer>
      </Stage>
    </RenderCtx.Provider>
  ))
  const t0 = performance.now()
  for (;;) { // images resolve from the warm cache within a few frames
    await frame()
    const st = stage as Konva.Stage | null
    if (st && st.find('.img-pending').length === 0) break
    if (performance.now() - t0 > 8000) break
  }
  return { stage: stage!, k, page, dispose: () => { root.unmount(); host.remove() } }
}

async function encode(c: HTMLCanvasElement, type: 'image/png' | 'image/jpeg', quality?: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, type, quality))
  if (!blob) throw new Error('Could not encode image (canvas too large?)')
  return new Uint8Array(await blob.arrayBuffer())
}
const rgbaOf = (c: HTMLCanvasElement): Uint8ClampedArray => c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
const isOpaque = (d: Uint8ClampedArray): boolean => { for (let i = 3; i < d.length; i += 4) if (d[i]! < 255) return false; return true }

export interface Needs { encoded: boolean; rgba: boolean }
async function rasterOf(node: Konva.Node, m: Mounted, needs: Needs): Promise<{ raster: Raster; rect: R } | null> {
  const box = node.getClientRect()
  const W = m.page.w * m.k, H = m.page.h * m.k
  const x0 = Math.max(0, Math.floor(box.x)), y0 = Math.max(0, Math.floor(box.y))
  const x1 = Math.min(Math.ceil(W), Math.ceil(box.x + box.width)), y1 = Math.min(Math.ceil(H), Math.ceil(box.y + box.height))
  if (x1 - x0 < 1 || y1 - y0 < 1) return null
  const c = node.toCanvas({ x: x0, y: y0, width: x1 - x0, height: y1 - y0, pixelRatio: 1 })
  const raster: Raster = { width: c.width, height: c.height }
  const data = needs.rgba || needs.encoded ? rgbaOf(c) : undefined
  if (needs.rgba) raster.rgba = data
  if (needs.encoded) {
    raster.opaque = isOpaque(data!)
    if (raster.opaque) raster.jpeg = await encode(c, 'image/jpeg', 0.92)
    else raster.png = await encode(c, 'image/png')
  }
  return { raster, rect: { x: x0 / m.k, y: y0 / m.k, w: c.width / m.k, h: c.height / m.k } }
}

const measureCtx = document.createElement('canvas').getContext('2d')!
/** A text node laid out as the canvas draws it (Konva's textArr + baseline rule). */
function runOf(t: Konva.Text, el: BoardElement, role: TextRun['role'], name: string): Omit<TextRun, 'raster' | 'rasterRect'> {
  const group = t.getParent()!
  const p = group.getTransform().point({ x: t.x(), y: t.y() })
  measureCtx.font = (t as unknown as { _getContextFont: () => string })._getContextFont()
  const mm = measureCtx.measureText('M')
  const ascent = mm.fontBoundingBoxAscent ?? mm.actualBoundingBoxAscent, descent = mm.fontBoundingBoxDescent ?? mm.actualBoundingBoxDescent
  const lh = t.lineHeight() * t.fontSize()
  const style = t.fontStyle()
  const family = /^"([^"]+)"/.exec(t.fontFamily())?.[1] ?? t.fontFamily()
  return {
    id: role === 'label' ? `${el.id}-label` : el.id, name, role, font: family,
    bold: /bold|[6-9]00/.test(style), italic: /italic/.test(style),
    size: t.fontSize(), color: String(t.fill()), opacity: el.opacity * t.opacity(), align: (t.align() as TextRun['align']) || 'left',
    letterSpacing: t.letterSpacing(), lineHeight: t.lineHeight(), baseline: (ascent - descent) / 2 + lh / 2,
    lines: (t as unknown as { textArr: { text: string; width: number }[] }).textArr.map((l) => ({ text: l.text, width: l.width })),
    x: p.x, y: p.y, w: t.width(), h: t.height(), rotation: el.rotation
  }
}

/** Collect one page: per-element rasters (labels hidden), text runs, vectors, and optionally the flat page. */
export async function collectPage(scene: Scene, name: string, needs: Needs & { flat?: 'png' | 'jpeg' | 'rgba'; jpegQuality?: number; itemsSkip?: boolean }, onItem?: () => void): Promise<ExportPage> {
  const m = await mountScene(scene)
  try {
    const items: ExportItem[] = []
    const labels = m.stage.find('.label')
    for (const el of needs.itemsSkip ? [] : scene.elements) {
      if (el.hidden) { onItem?.(); continue }
      const g = m.stage.findOne<Konva.Group>((n: Konva.Node) => n.id() === el.id && n.name() === 'element')
      if (!g) { onItem?.(); continue }
      labels.forEach((l) => l.visible(false))
      const r = await rasterOf(g, m, needs)
      labels.forEach((l) => l.visible(true))
      if (!r) { onItem?.(); continue }
      const folder = el.kind === 'image' ? exportFolder(el.segment, el.meta.category.split('/')[1] ?? '') : []
      const it: ExportItem = { id: el.id, name: el.name || el.kind, segment: el.segment, kind: el.kind, folder: folder.length ? folder : [SEGMENT_LABEL[el.segment]], rect: r.rect, raster: r.raster }
      if (el.kind === 'text') {
        const t = g.findOne('.text') as Konva.Text | undefined
        if (t) it.text = { ...runOf(t, el, 'text', it.name), raster: r.raster, rasterRect: r.rect }
      }
      if (el.kind === 'shape' && el.shape !== 'arch') it.vector = { shape: el.shape === 'ellipse' ? 'ellipse' : el.shape === 'line' ? 'line' : 'rect', fill: el.fill, stroke: el.stroke, strokeWidth: el.strokeWidth, radius: el.radius, x: el.x, y: el.y, w: el.w, h: el.h, rotation: el.rotation, opacity: el.opacity }
      if (el.kind === 'swatch') {
        it.vector = { shape: el.shape === 'circle' ? 'ellipse' : 'rect', fill: el.color, stroke: '', strokeWidth: 0, radius: 0, x: el.x, y: el.y, w: el.w, h: el.h, rotation: el.rotation, opacity: el.opacity }
        it.swatch = { color: el.color, name: el.colorName, showHex: el.showHex }
      }
      const lab = g.findOne('.label') as Konva.Text | undefined
      if (lab && lab.text().trim()) {
        const lr = await rasterOf(lab, m, { encoded: needs.encoded, rgba: needs.rgba })
        it.label = { ...runOf(lab, el, 'label', `${it.name} – label`), ...(lr ? { raster: lr.raster, rasterRect: lr.rect } : {}) }
      }
      items.push(it)
      onItem?.()
      await tick()
    }
    const page: ExportPage = { name, w: m.page.w, h: m.page.h, background: scene.background, items }
    if (needs.flat) {
      const W = Math.round(m.page.w * m.k), H = Math.round(m.page.h * m.k)
      const c = m.stage.toCanvas({ x: 0, y: 0, width: W, height: H, pixelRatio: 1 })
      page.flat = { width: c.width, height: c.height }
      if (needs.flat === 'rgba') page.flat.rgba = rgbaOf(c)
      else if (needs.flat === 'png') page.flat.png = await encode(c, 'image/png')
      else page.flat.jpeg = await encode(c, 'image/jpeg', needs.jpegQuality ?? 0.92)
    }
    return page
  } finally { m.dispose() }
}
