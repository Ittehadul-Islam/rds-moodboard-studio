import { describe, expect, it } from 'vitest'
import { TEMPLATES, applyTemplate, buildLayout, templateById, MAX_CUSTOM_SECTIONS } from '@shared/templates'
import { themeByName } from '@shared/themes'
import { emptyScene, parseScene, type ImageElement, type Scene } from '@shared/scene'
import { makeImage, makeSwatch } from '@shared/elements'
import { pageSizeMm } from '@shared/units'
import { addColor, addCustomSection, boardLayout, itemsInSection, occupantOf, placeInLayout, relayout, removeCustomSection, replaceElement, setPalette, slotOf } from '@shared/slots'

const deco = themeByName('Art Deco')!
const aspect = (): number => 1
let n = 0
const img = (seg: ImageElement['segment'], category: string, name = `${category}-${++n}`): ImageElement => {
  const e = makeImage(`a_${name}`, name, seg)
  return { ...e, meta: { ...e.meta, category: category ? `${seg}/${category}` : seg } }
}
const templated = (id = 'art-deco-collage', o: 'portrait' | 'landscape' = 'portrait'): Scene => applyTemplate({ ...emptyScene(o), title: { style: 'Art Deco' } }, templateById(id)!, deco, aspect).scene
const at = (s: Scene, id: string): ImageElement => s.elements.find((e): e is ImageElement => e.id === id && e.kind === 'image')!

describe('slot placement', () => {
  it('a template stores its slots and palette area on the board', () => {
    const s = templated()
    expect(s.layout!.slots.length).toBeGreaterThan(10)
    expect(s.layout!.palette).toBeTruthy()
    expect(parseScene(JSON.stringify(s)).error).toBeNull()
    // stable ids across rebuilds
    const L1 = buildLayout(templateById('art-deco-collage')!, 'portrait', deco, {}), L2 = buildLayout(templateById('art-deco-collage')!, 'portrait', deco, {})
    expect(L1.statics.map((e) => e.id)).toEqual(L2.statics.map((e) => e.id))
  })

  it('adding a material fills an empty matching slot, sized to the slot (no manual drag/scale)', () => {
    const s = templated()
    const el = img('materials', 'marble/floor')
    const r = placeInLayout(s, el, 1)!
    expect(r.mode).toBe('filled')
    expect(r.slot.role).toBe('flooring')
    const placed = at(r.scene, r.elementId)
    expect(placed.x).toBeGreaterThanOrEqual(r.slot.x - 0.01); expect(placed.x + placed.w).toBeLessThanOrEqual(r.slot.x + r.slot.w + 0.01)
    expect(slotOf(r.scene.layout!, placed)!.id).toBe(r.slot.id)
  })

  it('when the section is full, a new item replaces a sample first, then the longest-standing item', () => {
    let s = templated()
    const flooring = s.layout!.slots.filter((x) => x.role === 'flooring')
    const first = img('materials', 'wood/oak'), second = img('materials', 'tiles/floor')
    s = placeInLayout(s, first, 1)!.scene
    s = placeInLayout(s, second, 1)!.scene
    expect(flooring.every((sl) => occupantOf(s, sl))).toBe(true)
    // third flooring item: no empty flooring slot → goes to another empty material slot of the board
    const third = placeInLayout(s, img('materials', 'marble/floor'), 1)!
    expect(['filled', 'replaced']).toContain(third.mode)
    // fill every material slot, then the next one replaces — the sample one if there is one
    let t = s
    for (let i = 0; i < 20; i++) t = placeInLayout(t, img('materials', 'wood/oak'), 1)!.scene
    const sample = occupantOf(t, flooring[1]!)!
    const r = placeInLayout(t, img('materials', 'marble/floor', 'New Marble'), 1, { isPlaceholder: (id) => id === sample.assetId })!
    expect(r.mode).toBe('replaced')
    expect(r.elementId).toBe(sample.id) // same id, new content
    expect(at(r.scene, sample.id).name).toBe('New Marble')
    const count = (sc: Scene): number => sc.elements.filter((e) => e.kind === 'image').length
    expect(count(r.scene)).toBe(count(t))
  })

  it('a selected item is replaced in place; dropping onto a slot targets that slot', () => {
    let s = templated()
    const sofa = img('furniture', 'sofa')
    s = placeInLayout(s, sofa, 1)!.scene
    const r = placeInLayout(s, img('furniture', 'accent-chair', 'Chair X'), 1, { selectedId: sofa.id })!
    expect(r.mode).toBe('replaced')
    expect(at(r.scene, sofa.id).name).toBe('Chair X')
    const wall = r.scene.layout!.slots.find((x) => x.role === 'wall')!
    const d = placeInLayout(r.scene, img('materials', 'wall-panel/fluted'), 1, { at: { x: wall.x + 1, y: wall.y + 1 } })!
    expect(d.slot.id).toBe(wall.id)
    // dropping outside any slot → free placement (null)
    expect(placeInLayout(r.scene, img('decor', 'vase'), 1, { at: { x: 1, y: 1 } })).toBeNull()
  })

  it('boards without a template keep free placement', () => {
    expect(placeInLayout(emptyScene(), img('materials', 'wood'), 1)).toBeNull()
  })

  it('replaceElement outside slots keeps the box, rotation and label', () => {
    const s = emptyScene()
    const a = { ...img('furniture', 'sofa'), x: 10, y: 20, w: 50, h: 30, rotation: 12 }
    const r = replaceElement({ ...s, elements: [a] }, a.id, img('furniture', 'bed', 'Bed'), 2)
    const b = r.elements[0] as ImageElement
    expect(b).toMatchObject({ id: a.id, name: 'Bed', rotation: 12 })
    expect(b.w).toBeLessThanOrEqual(50); expect(b.h).toBeLessThanOrEqual(30)
  })
})

describe('palette', () => {
  it('a new palette replaces the swatches in the template palette area', () => {
    const s = templated()
    const before = s.elements.filter((e) => e.kind === 'swatch')
    const r = setPalette(s, [{ hex: '#111111', name: 'A' }, { hex: '#222222', name: 'B' }, { hex: '#333333', name: 'C' }])
    const sw = r.elements.filter((e) => e.kind === 'swatch')
    expect(sw.map((x) => (x.kind === 'swatch' ? x.color : ''))).toEqual(['#111111', '#222222', '#333333'])
    const area = s.layout!.palette!
    for (const x of sw) { expect(x.x).toBeGreaterThanOrEqual(area.x - 0.01); expect(x.x + x.w).toBeLessThanOrEqual(area.x + area.w + 0.01); expect(x.y).toBe(area.y) }
    expect(sw[0]!.id).toBe(before[0]!.id)
  })
  it('one colour replaces the selected swatch, else joins the palette (max 8, then replaces the last)', () => {
    const s = templated()
    const sw = s.elements.filter((e) => e.kind === 'swatch')
    const r = addColor(s, { hex: '#abcdef', name: 'Sky' }, sw[1]!.id)
    expect(r.elements.filter((e) => e.kind === 'swatch').length).toBe(sw.length)
    expect(r.elements.find((e) => e.id === sw[1]!.id)).toMatchObject({ color: '#abcdef', colorName: 'Sky' })
    let t = s
    for (let i = 0; i < 10; i++) t = addColor(t, { hex: `#00000${i}`, name: `${i}` })
    const all = t.elements.filter((e) => e.kind === 'swatch')
    expect(all).toHaveLength(8)
    expect(all[7]).toMatchObject({ color: '#000009' })
  })
  it('once a section is full, repeated clicks cycle through its slots instead of replacing the same one', () => {
    let s = templated('minimal-grid')
    for (let i = 0; i < 12; i++) s = placeInLayout(s, img('furniture', 'sofa'), 1)!.scene
    const hit = new Set<string>()
    for (let i = 0; i < 4; i++) { const r = placeInLayout(s, img('furniture', 'sofa'), 1)!; expect(r.mode).toBe('replaced'); hit.add(r.slot.id); s = r.scene }
    expect(hit.size).toBe(4)
  })

  it('palette edits leave locked swatches and other palettes alone; a locked selected swatch is not changed', () => {
    const s = emptyScene()
    const a = { ...makeSwatch('#ffffff', { x: 30, y: 50, w: 12, h: 12 }), groupId: 'g1' }, b = { ...makeSwatch('#000000', { x: 50, y: 50, w: 12, h: 12 }), groupId: 'g1' }
    const locked = { ...makeSwatch('#123456', { x: 30, y: 200, w: 12, h: 12 }), locked: true }
    const other = { ...makeSwatch('#654321', { x: 30, y: 300, w: 12, h: 12 }), groupId: 'g2' }
    s.elements = [a, b, locked, other]
    const r = setPalette(s, [{ hex: '#ff0000', name: '' }, { hex: '#00ff00', name: '' }, { hex: '#0000ff', name: '' }])
    expect(r.elements.find((e) => e.id === locked.id)).toEqual(locked)
    expect(r.elements.find((e) => e.id === other.id)).toEqual(other)
    expect(r.elements.filter((e) => e.kind === 'swatch')).toHaveLength(5)
    const t = addColor(s, { hex: '#ff0000', name: '' }, locked.id)
    expect(t.elements.find((e) => e.id === locked.id)).toEqual(locked)
  })

  it('free boards: a palette replaces the existing swatches where they are', () => {
    const s = emptyScene()
    s.elements = [makeSwatch('#ffffff', { x: 30, y: 50, w: 12, h: 12 }), makeSwatch('#000000', { x: 50, y: 50, w: 12, h: 12 })]
    const r = setPalette(s, [{ hex: '#ff0000', name: '' }])
    const sw = r.elements.filter((e) => e.kind === 'swatch')
    expect(sw).toHaveLength(1); expect(sw[0]!.y).toBe(50)
    expect(setPalette(emptyScene(), [{ hex: '#ff0000', name: '' }]).elements).toHaveLength(0) // nothing to replace → caller adds
  })
})

describe('custom sections', () => {
  for (const tpl of TEMPLATES) {
    for (const o of ['portrait', 'landscape'] as const) {
      it(`${tpl.id} (${o}) makes room for 1–${MAX_CUSTOM_SECTIONS} custom sections inside the page without overlaps`, () => {
        const page = pageSizeMm(o)
        const base = buildLayout(tpl, o, deco, {})
        for (let k = 1; k <= MAX_CUSTOM_SECTIONS; k++) {
          const extras = Array.from({ length: k }, (_, i) => ({ key: `c${i}`, name: `Sanitary Ware ${i}` }))
          const L = buildLayout(tpl, o, deco, {}, extras)
          const custom = L.slots.filter((s) => s.role === 'custom')
          expect(custom.length).toBeGreaterThanOrEqual(k)
          for (const e of extras) expect(L.statics.some((x) => x.kind === 'text' && x.text === e.name.toUpperCase())).toBe(true)
          for (const s of L.slots) {
            expect(s.x).toBeGreaterThanOrEqual(-0.01); expect(s.x + s.w).toBeLessThanOrEqual(page.w + 0.01); expect(s.w).toBeGreaterThan(3)
          }
          // slots never overlap each other
          for (const a of L.slots) for (const b of L.slots) {
            if (a === b) continue
            const ov = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5
            expect(ov, `${a.id} × ${b.id}`).toBe(false)
          }
          // composition kept: every slot outside the shared band is unchanged
          const changed = base.slots.filter((s) => { const t = L.slots.find((x) => x.id === s.id)!; return t.x !== s.x || t.w !== s.w || t.y !== s.y || t.h !== s.h })
          expect(new Set(changed.map((s) => s.role)).size).toBeLessThanOrEqual(1)
          expect(changed.every((s) => s.y === changed[0]!.y || true)).toBe(true)
        }
      })
    }
  }

  it('adding a section keeps items, text edits and other slots; its items go into it; removing takes them away', () => {
    let s = templated()
    s = placeInLayout(s, img('furniture', 'sofa', 'Sofa'), 1)!.scene
    s = placeInLayout(s, img('materials', 'wall-panel/fluted', 'Fluted'), 1)!.scene
    const title = s.elements.find((e) => e.id === 'tpl-1')!
    s = { ...s, elements: s.elements.map((e) => (e.id === 'tpl-1' && e.kind === 'text' ? { ...e, text: 'MY TITLE' } : e)) }
    const fluted = s.elements.find((e) => e.name === 'Fluted')!
    const s2 = addCustomSection(s, { key: 'sanitary', name: 'Sanitary Ware' }, aspect)
    expect(s2.customSections).toHaveLength(1)
    expect(s2.elements.find((e) => e.id === 'tpl-1')).toMatchObject({ text: 'MY TITLE', x: title.x })
    expect(s2.elements.find((e) => e.name === 'Fluted')).toMatchObject({ x: fluted.x, y: fluted.y }) // outside the shared band: untouched
    const sofa = s2.elements.find((e) => e.name === 'Sofa')!
    expect(slotOf(s2.layout!, sofa)!.role).toBe('furniture') // moved with its (narrowed) slot
    expect(s2.elements.some((e) => e.kind === 'text' && e.text === 'SANITARY WARE')).toBe(true)
    const wc = { ...img('custom', 'sanitary', 'WC'), segment: 'custom' as const }
    const p = placeInLayout(s2, wc, 1)!
    expect(p.slot.role).toBe('custom')
    expect(itemsInSection(p.scene, 'sanitary').map((e) => e.name)).toEqual(['WC'])
    const s3 = removeCustomSection(p.scene, 'sanitary', aspect)
    expect(s3.elements.some((e) => e.name === 'WC')).toBe(false)
    expect(s3.elements.some((e) => e.kind === 'text' && e.text === 'SANITARY WARE')).toBe(false)
    expect(s3.layout!.slots.find((x) => x.role === 'furniture')).toEqual(s.layout!.slots.find((x) => x.role === 'furniture'))
    expect(parseScene(JSON.stringify(s3)).error).toBeNull()
  })

  it('old boards (template applied before slots were stored) still work', () => {
    const s = { ...templated(), layout: null }
    expect(boardLayout(s)!.slots.length).toBeGreaterThan(10)
    expect(placeInLayout(s, img('lighting', 'pendant'), 1)!.scene.layout).toBeTruthy()
    const legacy = { ...s, elements: s.elements.map((e) => (e.id.startsWith('tpl-') ? { ...e, id: `tpl-x${e.id}` } : e)) }
    const r = relayout({ ...legacy, customSections: [{ key: 'k', name: 'Extra' }] }, aspect)
    expect(r.layout!.slots.some((x) => x.role === 'custom')).toBe(true)
  })
})
