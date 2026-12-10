export interface Palette { id: string; name: string; colors: string[]; theme: string; isPreset: boolean; createdAt: string }

export const HEX_RE = /^#[0-9a-f]{6}$/i
export function normalizeHex(input: string): string | null {
  let s = input.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('')
  return /^[0-9a-f]{6}$/i.test(s) ? `#${s.toLowerCase()}` : null
}
export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}
export function parseRgb(input: string): string | null {
  const m = input.match(/^\s*(?:rgb\s*\()?\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*\)?\s*$/i)
  if (!m) return null
  const v = m.slice(1, 4).map(Number)
  return v.every((x) => x <= 255) ? rgbToHex(v[0]!, v[1]!, v[2]!) : null
}
/** Relative luminance → pick readable label colour on a swatch. */
export function isDark(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! < 0.4
}

/**
 * Median-cut-lite palette extraction from RGBA pixels (used for "extract from image" alongside node-vibrant).
 * Deterministic and dependency-free so it can run in a worker and in unit tests.
 */
export function extractPalette(rgba: Uint8ClampedArray | Uint8Array, count = 6): string[] {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
  for (let i = 0; i < rgba.length; i += 4 * 3) {
    if (rgba[i + 3]! < 128) continue
    const r = rgba[i]!, g = rgba[i + 1]!, b = rgba[i + 2]!
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    e.n++; e.r += r; e.g += g; e.b += b
    buckets.set(key, e)
  }
  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n).map((e) => [e.r / e.n, e.g / e.n, e.b / e.n] as const)
  const picked: (readonly [number, number, number])[] = []
  for (const c of sorted) {
    if (picked.every((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 38)) picked.push(c)
    if (picked.length >= count) break
  }
  return picked.map((c) => rgbToHex(c[0], c[1], c[2]))
}
