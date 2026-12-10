/**
 * Offline background removal for product shots on a plain backdrop (white / grey / flat colour).
 * Flood-fills from the image border through pixels close to the backdrop colour, then feathers the edge.
 * No ML model and no network (D-35). Works on raw RGBA so it runs in a worker, the renderer or tests.
 */
export interface BgRemoveOptions { tolerance?: number; feather?: number }
export interface BgRemoveResult { data: Uint8ClampedArray; removed: number; backdrop: [number, number, number] | null }

const dist = (d: Uint8ClampedArray, i: number, c: [number, number, number]): number => {
  const dr = d[i]! - c[0], dg = d[i + 1]! - c[1], db = d[i + 2]! - c[2]
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db)
}

/** Backdrop = median of the border pixels, if the border is mostly one colour. */
export function detectBackdrop(d: Uint8ClampedArray, w: number, h: number, tolerance = 28): [number, number, number] | null {
  const idx: number[] = []
  for (let x = 0; x < w; x++) { idx.push(x * 4, ((h - 1) * w + x) * 4) }
  for (let y = 1; y < h - 1; y++) { idx.push(y * w * 4, (y * w + w - 1) * 4) }
  const med = (k: number): number => { const v = idx.map((i) => d[i + k]!).sort((a, b) => a - b); return v[v.length >> 1]! }
  const c: [number, number, number] = [med(0), med(1), med(2)]
  const close = idx.filter((i) => d[i + 3]! > 0 && dist(d, i, c) <= tolerance).length
  return close / idx.length >= 0.6 ? c : null
}

export function removeBackground(src: Uint8ClampedArray, w: number, h: number, o: BgRemoveOptions = {}): BgRemoveResult {
  const tol = o.tolerance ?? 28, feather = o.feather ?? 2
  const data = new Uint8ClampedArray(src)
  const bg = detectBackdrop(data, w, h, tol)
  if (!bg) return { data, removed: 0, backdrop: null }
  const n = w * h
  const mark = new Uint8Array(n) // 1 = background
  const stack: number[] = []
  const tryPush = (p: number): void => { if (!mark[p] && dist(data, p * 4, bg) <= tol) { mark[p] = 1; stack.push(p) } }
  for (let x = 0; x < w; x++) { tryPush(x); tryPush((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { tryPush(y * w); tryPush(y * w + w - 1) }
  while (stack.length) {
    const p = stack.pop()!
    const x = p % w, y = (p - x) / w
    if (x > 0) tryPush(p - 1)
    if (x < w - 1) tryPush(p + 1)
    if (y > 0) tryPush(p - w)
    if (y < h - 1) tryPush(p + w)
  }
  // distance (in px, chessboard) from each foreground pixel to the background, capped at `feather`
  let removed = 0
  const near = new Float32Array(n).fill(Infinity)
  for (let p = 0; p < n; p++) if (mark[p]) { near[p] = 0; removed++ }
  const r = Math.ceil(feather)
  for (let pass = 0; pass < r; pass++) {
    for (let p = 0; p < n; p++) {
      if (near[p] !== Infinity) continue
      const x = p % w, y = (p - x) / w
      let m = Infinity
      if (x > 0) m = Math.min(m, near[p - 1]!)
      if (x < w - 1) m = Math.min(m, near[p + 1]!)
      if (y > 0) m = Math.min(m, near[p - w]!)
      if (y < h - 1) m = Math.min(m, near[p + w]!)
      if (m === pass) near[p] = pass + 1
    }
  }
  for (let p = 0; p < n; p++) {
    const i = p * 4
    if (mark[p]) { data[i + 3] = 0; continue }
    const d0 = near[p]!
    if (d0 !== Infinity && d0 <= feather) {
      // soft edge: pixels that look like the backdrop fade more
      const sim = Math.min(1, dist(data, i, bg) / (tol * 2))
      const a = Math.min(1, (d0 / (feather + 1)) + sim * 0.6)
      data[i + 3] = Math.round(data[i + 3]! * a)
    }
  }
  return { data, removed: removed / n, backdrop: bg }
}
