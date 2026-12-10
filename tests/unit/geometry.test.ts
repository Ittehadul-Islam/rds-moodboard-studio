import { describe, expect, it } from 'vitest'
import { align, archPath, coverCrop, cropFromZoomPan, distribute, fitContain, rotatedBounds, snap, unionBounds } from '@shared/geometry'
import { mmToEmu, mmToPt, pagePixels, pageSizeMm } from '@shared/units'

describe('units', () => {
  it('A3 at 300 DPI is 3508×4961 portrait and swaps for landscape', () => {
    expect(pagePixels('portrait')).toEqual({ w: 3508, h: 4961 })
    expect(pagePixels('landscape')).toEqual({ w: 4961, h: 3508 })
    expect(pageSizeMm('landscape')).toEqual({ w: 420, h: 297 })
    expect(mmToPt(297)).toBeCloseTo(841.89, 1)
    expect(mmToEmu(25.4)).toBe(914400)
  })
})

describe('geometry', () => {
  it('rotated bounds', () => {
    const r = rotatedBounds({ x: 0, y: 0, w: 10, h: 20, rotation: 90 })
    expect(r.x).toBeCloseTo(-20); expect(r.w).toBeCloseTo(20); expect(r.h).toBeCloseTo(10)
    expect(rotatedBounds({ x: 1, y: 2, w: 3, h: 4 })).toEqual({ x: 1, y: 2, w: 3, h: 4 })
    expect(unionBounds([])).toBeNull()
  })
  it('aligns to selection or page', () => {
    const boxes = [{ x: 10, y: 10, w: 10, h: 10 }, { x: 50, y: 30, w: 20, h: 10 }]
    expect(align(boxes, 'left')).toEqual([{ x: 10, y: 10 }, { x: 10, y: 30 }])
    expect(align(boxes, 'right')).toEqual([{ x: 60, y: 10 }, { x: 50, y: 30 }])
    expect(align(boxes, 'hcenter').map((p) => p.x)).toEqual([35, 30])
    expect(align(boxes, 'top').map((p) => p.y)).toEqual([10, 10])
    expect(align(boxes, 'bottom').map((p) => p.y)).toEqual([30, 30])
    expect(align(boxes, 'vcenter').map((p) => p.y)).toEqual([20, 20])
    expect(align([boxes[0]!], 'hcenter', { x: 0, y: 0, w: 100, h: 100 })).toEqual([{ x: 45, y: 10 }])
  })
  it('distributes with equal gaps', () => {
    const out = distribute([{ x: 0, y: 0, w: 10, h: 5 }, { x: 80, y: 0, w: 20, h: 5 }, { x: 15, y: 0, w: 10, h: 5 }], 'h')
    expect(out.map((p) => p.x)).toEqual([0, 80, 40])
    expect(distribute([{ x: 0, y: 0, w: 1, h: 1 }], 'v')).toEqual([{ x: 0, y: 0 }])
    expect(distribute([{ x: 0, y: 0, w: 5, h: 10 }, { x: 0, y: 90, w: 5, h: 10 }, { x: 0, y: 20, w: 5, h: 10 }], 'v').map((p) => p.y)).toEqual([0, 90, 45])
  })
  it('snaps to nearby edges/centres and emits guides; grid fallback', () => {
    const r = snap({ x: 48.5, y: 10, w: 10, h: 10 }, [{ x: 0, y: 0, w: 50, h: 50 }], 2)
    expect(r.dx).toBeCloseTo(1.5)
    expect(r.guides.some((g) => g.orientation === 'v' && g.pos === 50)).toBe(true)
    expect(snap({ x: 30, y: 30, w: 5, h: 5 }, [{ x: 0, y: 0, w: 5, h: 5 }], 1)).toEqual({ dx: 0, dy: 0, guides: [] })
    const g = snap({ x: 31, y: 34, w: 5, h: 5 }, [], 1, 10)
    expect([g.dx, g.dy]).toEqual([-1, -4])
  })
  it('fit/cover/crop helpers', () => {
    expect(fitContain(200, 100, 50, 50)).toEqual({ w: 50, h: 25 })
    expect(coverCrop(200, 100, 50, 50)).toEqual({ x: 50, y: 0, w: 100, h: 100 })
    expect(coverCrop(100, 200, 50, 50)).toEqual({ x: 0, y: 50, w: 100, h: 100 })
    expect(coverCrop(100, 100, 1, 1, { x: 0.1, y: 0.2, w: 0.5, h: 0.5 })).toEqual({ x: 10, y: 20, w: 50, h: 50 })
    const c = cropFromZoomPan(200, 100, 50, 50, 2, 0, 0)
    expect(c).toEqual({ x: 0.375, y: 0.25, w: 0.25, h: 0.5 })
    const edge = cropFromZoomPan(200, 100, 50, 50, 2, 1, 1)
    expect(edge.x + edge.w).toBeCloseTo(1); expect(edge.y + edge.h).toBeCloseTo(1)
    expect(archPath(10, 20)).toContain('A5 5')
  })
})
