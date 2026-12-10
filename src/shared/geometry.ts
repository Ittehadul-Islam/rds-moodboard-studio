/** Pure geometry helpers (mm units). Rotation is about the element's top-left (Konva convention). */
export interface Box { x: number; y: number; w: number; h: number; rotation?: number }
export interface Rect { x: number; y: number; w: number; h: number }

export function rotatedBounds(b: Box): Rect {
  const r = ((b.rotation ?? 0) * Math.PI) / 180
  if (!r) return { x: b.x, y: b.y, w: b.w, h: b.h }
  const cos = Math.cos(r), sin = Math.sin(r)
  const pts = [[0, 0], [b.w, 0], [b.w, b.h], [0, b.h]].map(([px, py]) => [b.x + px! * cos - py! * sin, b.y + px! * sin + py! * cos])
  const xs = pts.map((p) => p[0]!), ys = pts.map((p) => p[1]!)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export function unionBounds(boxes: Box[]): Rect | null {
  if (boxes.length === 0) return null
  const rs = boxes.map(rotatedBounds)
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y))
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y }
}

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

/** Align boxes to their union (or to the page when only one box is given). Returns new x/y per index. */
export function align(boxes: Box[], mode: AlignMode, page?: Rect): { x: number; y: number }[] {
  const ref = boxes.length === 1 && page ? page : unionBounds(boxes)
  if (!ref) return []
  return boxes.map((b) => {
    const r = rotatedBounds(b)
    const offX = b.x - r.x, offY = b.y - r.y
    switch (mode) {
      case 'left': return { x: ref.x + offX, y: b.y }
      case 'right': return { x: ref.x + ref.w - r.w + offX, y: b.y }
      case 'hcenter': return { x: ref.x + (ref.w - r.w) / 2 + offX, y: b.y }
      case 'top': return { x: b.x, y: ref.y + offY }
      case 'bottom': return { x: b.x, y: ref.y + ref.h - r.h + offY }
      case 'vcenter': return { x: b.x, y: ref.y + (ref.h - r.h) / 2 + offY }
    }
  })
}

/** Distribute with equal gaps between outer items. Requires ≥3 boxes; result is in input order. */
export function distribute(boxes: Box[], axis: 'h' | 'v'): { x: number; y: number }[] {
  const out = boxes.map((b) => ({ x: b.x, y: b.y }))
  if (boxes.length < 3) return out
  const items = boxes.map((b, i) => ({ i, b, r: rotatedBounds(b) }))
  const pos = (r: Rect): number => (axis === 'h' ? r.x : r.y)
  const size = (r: Rect): number => (axis === 'h' ? r.w : r.h)
  items.sort((a, z) => pos(a.r) - pos(z.r))
  const first = items[0]!, last = items[items.length - 1]!
  const span = pos(last.r) + size(last.r) - pos(first.r)
  const total = items.reduce((s, it) => s + size(it.r), 0)
  const gap = (span - total) / (items.length - 1)
  let cursor = pos(first.r)
  for (const it of items) {
    const delta = cursor - pos(it.r)
    if (axis === 'h') out[it.i]!.x = it.b.x + delta
    else out[it.i]!.y = it.b.y + delta
    cursor += size(it.r) + gap
  }
  return out
}

export interface Guide { orientation: 'v' | 'h'; pos: number; from: number; to: number }
export interface SnapResult { dx: number; dy: number; guides: Guide[] }

/**
 * Smart-guide snapping: compare the moving rect's left/centre/right and top/middle/bottom
 * against the same lines of the targets (other elements + page). Returns the correction to apply.
 */
export function snap(moving: Rect, targets: Rect[], threshold: number, gridSize = 0): SnapResult {
  const xs = (r: Rect): number[] => [r.x, r.x + r.w / 2, r.x + r.w]
  const ys = (r: Rect): number[] => [r.y, r.y + r.h / 2, r.y + r.h]
  let best: { d: number; v: number; t: Rect | null } = { d: threshold + 1, v: 0, t: null }
  let bestY: { d: number; v: number; t: Rect | null } = { d: threshold + 1, v: 0, t: null }
  for (const t of targets) {
    for (const m of xs(moving)) for (const tx of xs(t)) { const d = Math.abs(tx - m); if (d < best.d) best = { d, v: tx - m, t } }
    for (const m of ys(moving)) for (const ty of ys(t)) { const d = Math.abs(ty - m); if (d < bestY.d) bestY = { d, v: ty - m, t } }
  }
  let dx = best.d <= threshold ? best.v : 0
  let dy = bestY.d <= threshold ? bestY.v : 0
  if (gridSize > 0) {
    if (best.d > threshold) dx = Math.round(moving.x / gridSize) * gridSize - moving.x
    if (bestY.d > threshold) dy = Math.round(moving.y / gridSize) * gridSize - moving.y
  }
  const guides: Guide[] = []
  const moved: Rect = { ...moving, x: moving.x + dx, y: moving.y + dy }
  if (best.d <= threshold && best.t) {
    const t = best.t
    for (const line of xs(moved)) if (xs(t).some((v) => Math.abs(v - line) < 1e-6))
      guides.push({ orientation: 'v', pos: line, from: Math.min(moved.y, t.y), to: Math.max(moved.y + moved.h, t.y + t.h) })
  }
  if (bestY.d <= threshold && bestY.t) {
    const t = bestY.t
    for (const line of ys(moved)) if (ys(t).some((v) => Math.abs(v - line) < 1e-6))
      guides.push({ orientation: 'h', pos: line, from: Math.min(moved.x, t.x), to: Math.max(moved.x + moved.w, t.x + t.w) })
  }
  return { dx, dy, guides }
}

/** Fit `content` (w×h) inside `frame` keeping aspect ratio. */
export function fitContain(cw: number, ch: number, fw: number, fh: number): { w: number; h: number } {
  const s = Math.min(fw / cw, fh / ch)
  return { w: cw * s, h: ch * s }
}

/** Source-pixel crop rect so an image of iw×ih "covers" a frame of aspect fw/fh. `crop` (fractions) overrides. */
export function coverCrop(iw: number, ih: number, fw: number, fh: number, crop?: { x: number; y: number; w: number; h: number } | null): Rect {
  if (crop) return { x: crop.x * iw, y: crop.y * ih, w: crop.w * iw, h: crop.h * ih }
  const fa = fw / fh, ia = iw / ih
  if (ia > fa) { const w = ih * fa; return { x: (iw - w) / 2, y: 0, w, h: ih } }
  const h = iw / fa
  return { x: 0, y: (ih - h) / 2, w: iw, h }
}

/** Zoom/pan helper for the crop controls: zoom ≥1, pan in -1..1 → fractional crop rect within the cover area. */
export function cropFromZoomPan(iw: number, ih: number, fw: number, fh: number, zoom: number, panX: number, panY: number): { x: number; y: number; w: number; h: number } {
  const base = coverCrop(iw, ih, fw, fh)
  const z = Math.max(1, zoom)
  const w = base.w / z, h = base.h / z
  const maxX = iw - w, maxY = ih - h
  const cx = base.x + (base.w - w) / 2 + (panX * maxX) / 2
  const cy = base.y + (base.h - h) / 2 + (panY * maxY) / 2
  const x = Math.min(Math.max(0, cx), maxX), y = Math.min(Math.max(0, cy), maxY)
  return { x: x / iw, y: y / ih, w: w / iw, h: h / ih }
}

/** SVG path for an arch (rect with semicircular top) in a w×h box. */
export function archPath(w: number, h: number): string {
  const r = Math.min(w / 2, h)
  return `M0 ${h} L0 ${r} A${w / 2} ${r} 0 0 1 ${w} ${r} L${w} ${h} Z`
}
