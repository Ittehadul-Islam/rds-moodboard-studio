import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HISTORY_LIMIT, expandGroups, useBoard } from '@renderer/stores/boardStore'
import { emptyScene, SceneSchema } from '@shared/scene'
import { makeImage, makeOrnament, makeShape, makeSwatch, makeText } from '@shared/elements'

const S = (): ReturnType<typeof useBoard.getState> => useBoard.getState()
beforeEach(() => { S().load('b1', emptyScene()) })

describe('boardStore', () => {
  it('adds, updates, undoes and redoes', () => {
    const t = makeText({ text: 'Hello' })
    S().add([t])
    expect(S().selection).toEqual([t.id])
    S().update(t.id, { x: 99 })
    expect(S().scene.elements[0]!.x).toBe(99)
    S().undo(); expect(S().scene.elements[0]!.x).toBe(20)
    S().undo(); expect(S().scene.elements).toHaveLength(0)
    expect(S().selection).toEqual([])
    S().redo(); S().redo(); expect(S().scene.elements[0]!.x).toBe(99)
    S().redo() // no-op
    S().undo(); S().add([makeSwatch('#fff')])
    expect(S().future).toHaveLength(0) // new commit clears redo
    expect(S().revision).toBeGreaterThan(0)
  })

  it('coalesces rapid edits with the same key', () => {
    const t = makeText({ text: 'x' }); S().add([t])
    S().update(t.id, { opacity: 0.9 }, 'op'); S().update(t.id, { opacity: 0.5 }, 'op'); S().update(t.id, { opacity: 0.2 }, 'op')
    expect(S().past).toHaveLength(2)
    S().undo(); expect(S().scene.elements[0]!.opacity).toBe(1)
    vi.useFakeTimers(); S().update(t.id, { opacity: 0.7 }, 'op'); vi.advanceTimersByTime(1000); S().update(t.id, { opacity: 0.6 }, 'op'); vi.useRealTimers()
    expect(S().past).toHaveLength(3)
  })

  it('caps history', () => {
    const t = makeText({ text: 'x' }); S().add([t])
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) S().update(t.id, { x: i })
    expect(S().past).toHaveLength(HISTORY_LIMIT)
    S().commit('noop', () => {}) // empty patch ignored
    expect(S().past).toHaveLength(HISTORY_LIMIT)
  })

  it('remove respects locks; duplicate/copy/paste/cut', () => {
    const a = makeShape('rect'); const b = makeShape('ellipse', { locked: true })
    S().add([a, b]); S().remove([a.id, b.id])
    expect(S().scene.elements.map((e) => e.id)).toEqual([b.id])
    S().remove([b.id]); expect(S().scene.elements).toHaveLength(1)
    S().toggleLock([b.id]); S().select([b.id]); S().duplicate()
    expect(S().scene.elements).toHaveLength(2); expect(S().scene.elements[1]!.x).toBe(b.x + 5)
    S().copy(); S().paste(); S().paste()
    expect(S().scene.elements).toHaveLength(4)
    expect(S().scene.elements[3]!.x).toBe(b.x + 15)
    S().cut(); expect(S().scene.elements).toHaveLength(3)
    S().duplicate([]); expect(S().scene.elements).toHaveLength(3)
  })

  it('nudges, reorders, moveTo', () => {
    const [a, b, c] = [makeShape('rect'), makeShape('rect'), makeShape('rect')]
    S().add([a!, b!, c!])
    S().select([a!.id]); S().nudge(1, -2)
    expect(S().scene.elements[0]).toMatchObject({ x: 41, y: 38 })
    S().reorder('front'); expect(S().scene.elements.map((e) => e.id)).toEqual([b!.id, c!.id, a!.id])
    S().reorder('back'); expect(S().scene.elements[0]!.id).toBe(a!.id)
    S().reorder('forward'); expect(S().scene.elements[1]!.id).toBe(a!.id)
    S().reorder('backward'); expect(S().scene.elements[0]!.id).toBe(a!.id)
    S().moveTo(a!.id, 99); expect(S().scene.elements[2]!.id).toBe(a!.id)
    S().moveTo('nope', 0)
    S().select([]); S().reorder('front'); S().nudge(1, 1)
  })

  it('groups select together and ungroup', () => {
    const [a, b, c] = [makeShape('rect'), makeShape('rect'), makeShape('rect')]
    S().add([a!, b!, c!]); S().select([a!.id, b!.id]); S().group()
    expect(S().scene.groups).toHaveLength(1)
    S().select([a!.id]); expect(S().selection.sort()).toEqual([a!.id, b!.id].sort())
    expect(expandGroups(S().scene, [c!.id])).toEqual([c!.id])
    S().select([c!.id], true); expect(S().selection).toHaveLength(3)
    S().select([c!.id], true); expect(S().selection).toHaveLength(2)
    S().ungroup(); expect(S().scene.groups).toHaveLength(0)
    S().select([a!.id]); expect(S().selection).toEqual([a!.id])
    S().group(); S().ungroup() // <2 selected, no group → no-ops
  })

  it('deleting a whole group removes its group entry; undo brings both back', () => {
    const [a, b] = [makeShape('rect'), makeShape('rect')]
    S().add([a!, b!]); S().select([a!.id, b!.id]); S().group()
    S().select([a!.id]); S().remove()
    expect(S().scene.elements).toHaveLength(0)
    expect(S().scene.groups).toHaveLength(0)
    S().undo()
    expect(S().scene.groups).toHaveLength(1)
  })

  it('selectAll skips locked/hidden; toggleHidden', () => {
    const [a, b] = [makeShape('rect'), makeShape('rect', { locked: true })]
    S().add([a!, b!]); S().toggleHidden(a!.id); S().selectAll()
    expect(S().selection).toEqual([])
    S().toggleHidden(a!.id); S().selectAll(); expect(S().selection).toEqual([a!.id])
  })

  it('align / distribute selection', () => {
    const els = [makeShape('rect', { x: 0, w: 10 }), makeShape('rect', { x: 50, w: 10 }), makeShape('rect', { x: 100, w: 10 })]
    S().add(els); S().select(els.map((e) => e.id))
    S().alignSel('top'); expect(new Set(S().scene.elements.map((e) => e.y)).size).toBe(1)
    S().updateMany([{ id: els[1]!.id, patch: { x: 10 } }], 'm')
    S().distributeSel('h'); expect(S().scene.elements[1]!.x).toBe(50)
    S().select([els[0]!.id]); S().alignSel('hcenter'); expect(S().scene.elements[0]!.x).toBe((297 - 10) / 2)
    S().distributeSel('v') // <3 → no-op
  })

  it('orientation change reflows, background, replaceScene; scene stays schema-valid', () => {
    const t = makeText({ text: 'T', x: 100, y: 200, w: 50, h: 10, fontSize: 10 })
    S().add([t, makeImage('a1', 'Sofa', 'furniture'), makeOrnament('deco-fan')])
    S().setOrientation('landscape')
    expect(S().scene.orientation).toBe('landscape')
    expect(S().scene.elements[0]!.w).toBeCloseTo(50 * (297 / 420))
    S().setOrientation('landscape') // no-op
    // a template's stored slots move with the items
    S().replaceScene({ ...S().scene, orientation: 'portrait', layout: { slots: [{ id: 's0', role: 'hero', x: 0, y: 0, w: 297, h: 210 }], palette: { x: 20, y: 400, w: 100, d: 10, shape: 'circle', hex: true } } }, 'tpl')
    S().setOrientation('landscape')
    const sl = S().scene.layout!.slots[0]!
    expect(sl.w).toBeCloseTo(297 * (297 / 420)); expect(sl.x + sl.w / 2).toBeCloseTo(148.5 * (420 / 297))
    expect(S().scene.layout!.palette!.y + 5 * (297 / 420)).toBeCloseTo(405 * (297 / 420))
    S().setOrientation('portrait')
    S().setBackground('#000000')
    expect(SceneSchema.safeParse(S().scene).success).toBe(true)
    const fresh = emptyScene('portrait'); S().replaceScene(fresh, 'Template')
    expect(S().scene.elements).toHaveLength(0)
    S().undo(); expect(S().scene.elements).toHaveLength(3)
    S().markSaved(5); expect(S().savedRevision).toBe(5)
  })
})
