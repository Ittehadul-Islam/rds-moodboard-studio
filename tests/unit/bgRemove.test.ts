import { describe, expect, it } from 'vitest'
import { detectBackdrop, removeBackground } from '@shared/bgRemove'

function img(w: number, h: number, bg: [number, number, number], obj: (x: number, y: number) => [number, number, number] | null): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = obj(x, y) ?? bg; d.set([c[0], c[1], c[2], 255], (y * w + x) * 4) }
  return d
}
const alpha = (d: Uint8ClampedArray, w: number, x: number, y: number): number => d[(y * w + x) * 4 + 3]!

describe('background removal', () => {
  it('removes a white backdrop around a product, keeps the product, feathers the edge', () => {
    const w = 60, h = 40
    const d = img(w, h, [250, 250, 248], (x, y) => (x >= 20 && x < 40 && y >= 10 && y < 30 ? [40, 70, 55] : null))
    const r = removeBackground(d, w, h)
    expect(r.backdrop).toEqual([250, 250, 248])
    expect(alpha(r.data, w, 0, 0)).toBe(0)
    expect(alpha(r.data, w, 30, 20)).toBe(255)
    expect(alpha(r.data, w, 20, 20)).toBeGreaterThan(0) // edge kept but softened
    expect(alpha(r.data, w, 20, 20)).toBeLessThan(255)
    expect(r.removed).toBeCloseTo(1 - (20 * 20) / (w * h), 2)
    expect(d[3]).toBe(255) // input untouched
  })
  it('keeps white areas inside the object that do not touch the border', () => {
    const w = 50, h = 50
    const d = img(w, h, [255, 255, 255], (x, y) => {
      const inRing = x >= 10 && x < 40 && y >= 10 && y < 40
      const hole = x >= 20 && x < 30 && y >= 20 && y < 30
      return inRing && !hole ? [120, 60, 30] : null
    })
    const r = removeBackground(d, w, h)
    expect(alpha(r.data, w, 25, 25)).toBe(255)
  })
  it('does nothing for photos without a plain backdrop', () => {
    const w = 30, h = 30
    const d = img(w, h, [0, 0, 0], (x, y) => [(x * 37) % 255, (y * 53) % 255, ((x + y) * 29) % 255])
    expect(detectBackdrop(d, w, h)).toBeNull()
    const r = removeBackground(d, w, h)
    expect(r.removed).toBe(0); expect(r.backdrop).toBeNull()
  })
  it('handles a grey studio backdrop with noise within tolerance', () => {
    const w = 40, h = 40
    const d = img(w, h, [200, 200, 200], (x, y) => (x > 12 && x < 28 && y > 12 && y < 28 ? [20, 20, 20] : [200 + ((x * y) % 9) - 4, 200, 200 - ((x + y) % 7)]))
    const r = removeBackground(d, w, h, { tolerance: 20, feather: 1 })
    expect(r.removed).toBeGreaterThan(0.7)
    expect(alpha(r.data, w, 20, 20)).toBe(255)
  })
})
