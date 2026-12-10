import { describe, expect, it } from 'vitest'
import { TEMPLATES, applyTemplate, roleAccepts, templateById, fitIntoSlot, suggestionQuery, type SlotRole } from '@shared/templates'
import { THEME_DEFS, themeByName } from '@shared/themes'
import { emptyScene, parseScene, type ImageElement } from '@shared/scene'
import { makeImage, makeText } from '@shared/elements'
import { pageSizeMm } from '@shared/units'

const deco = themeByName('Art Deco')!
const img = (seg: ImageElement['segment'], category: string, name = category): ImageElement => {
  const e = makeImage(`a_${name}`, name, seg)
  return { ...e, meta: { ...e.meta, category: category ? `${seg}/${category}` : seg } }
}

describe('templates', () => {
  it('ships at least 6 templates and every theme points to one', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(6)
    for (const t of THEME_DEFS) expect(templateById(t.templateId), t.name).toBeTruthy()
  })

  for (const tpl of TEMPLATES) {
    for (const o of ['portrait', 'landscape'] as const) {
      it(`${tpl.id} (${o}) keeps every slot and static on the page`, () => {
        const page = pageSizeMm(o)
        const L = tpl.build(o, deco, { style: 'Art Deco', space: 'Living Room' })
        expect(L.slots.length).toBeGreaterThanOrEqual(6)
        for (const s of [...L.slots, ...L.statics]) {
          expect(s.x).toBeGreaterThanOrEqual(0); expect(s.y).toBeGreaterThanOrEqual(0)
          expect(s.x + s.w).toBeLessThanOrEqual(page.w + 0.01); expect(s.y + s.h).toBeLessThanOrEqual(page.h + 0.01)
          expect(s.w).toBeGreaterThan(0); expect(s.h).toBeGreaterThan(0)
        }
        // result must be a valid scene
        const r = applyTemplate(emptyScene(o), tpl, deco, () => 1)
        expect(parseScene(JSON.stringify(r.scene)).error).toBeNull()
      })
    }
  }

  it('role matching is specific', () => {
    expect(roleAccepts('flooring', img('materials', 'marble/floor'))).toBe(true)
    expect(roleAccepts('flooring', img('materials', 'wood/oak'))).toBe(true)
    expect(roleAccepts('flooring', img('materials', 'fabrics/velvet'))).toBe(false)
    expect(roleAccepts('fabric', img('materials', 'fabrics/velvet'))).toBe(true)
    expect(roleAccepts('wall', img('materials', 'wall-panel/fluted-panel'))).toBe(true)
    expect(roleAccepts('finish', img('materials', 'handles/bar'))).toBe(true)
    expect(roleAccepts('ceiling', img('lighting', 'cove-profile'))).toBe(true)
    expect(roleAccepts('ceiling', img('inspiration', 'ceiling'))).toBe(true)
    expect(roleAccepts('hero', img('inspiration', 'hero'))).toBe(true)
    expect(roleAccepts('key', img('decor', 'vase'))).toBe(true)
    expect(roleAccepts('key', img('inspiration', 'hero'))).toBe(false)
    expect(roleAccepts('logo', img('logo', ''))).toBe(true)
    for (const r of ['furniture', 'lighting', 'decor', 'materials', 'inspiration'] as SlotRole[]) expect(roleAccepts(r, img(r as ImageElement['segment'], 'x'))).toBe(true)
  })

  it('auto-arranges images into matching slots, specific roles first', () => {
    const s = emptyScene()
    const floor = img('materials', 'marble/floor', 'floor'), velvet = img('materials', 'fabrics/velvet', 'velvet')
    const sofa = img('furniture', 'sofa'), hero = img('inspiration', 'hero'), lamp = img('lighting', 'pendant')
    const note = makeText({ text: 'keep me' })
    s.elements = [floor, velvet, sofa, hero, lamp, note]
    const tpl = templateById('art-deco-collage')!
    const r = applyTemplate(s, tpl, deco, (id) => (id === 'a_sofa' ? 2 : 1))
    expect(r.placed).toBe(5)
    expect(r.unplaced).toEqual([])
    expect(r.scene.templateId).toBe('art-deco-collage')
    expect(r.scene.background).toBe(deco.background)
    const L = tpl.build('portrait', deco, s.title)
    const byId = new Map(r.scene.elements.map((e) => [e.id, e]))
    const inside = (id: string, role: SlotRole): boolean => L.slots.some((sl) => sl.role === role && byId.get(id)!.x >= sl.x - 0.01 && byId.get(id)!.x + byId.get(id)!.w <= sl.x + sl.w + 0.01)
    expect(inside(floor.id, 'flooring')).toBe(true)
    expect(inside(sofa.id, 'furniture')).toBe(true)
    const sofaEl = byId.get(sofa.id)!; expect(sofaEl.w / sofaEl.h).toBeCloseTo(2, 3) // contain keeps aspect
    expect(byId.get(note.id)).toEqual(note) // non-image elements untouched
    // palette swatches from theme, grouped
    const sw = r.scene.elements.filter((e) => e.kind === 'swatch')
    expect(sw).toHaveLength(deco.palette.length)
    expect(new Set(sw.map((e) => e.groupId)).size).toBe(1)
    expect(r.scene.groups.some((g) => g.name === 'Palette')).toBe(true)
  })

  it('re-applying replaces template statics instead of stacking them and keeps custom palette', () => {
    const tpl = templateById('elegant-classic')!
    const once = applyTemplate(emptyScene(), tpl, deco, () => 1).scene
    const sw = once.elements.find((e) => e.kind === 'swatch')!
    if (sw.kind === 'swatch') sw.color = '#123456'
    const twice = applyTemplate(once, templateById('minimal-grid')!, deco, () => 1).scene
    const statics = twice.elements.filter((e) => e.name.startsWith('tpl:'))
    expect(statics.length).toBe(templateById('minimal-grid')!.build('portrait', deco, {}).statics.length)
    expect(twice.elements.some((e) => e.kind === 'swatch' && e.color === '#123456')).toBe(true)
    const fromTheme = applyTemplate(once, tpl, deco, () => 1, { paletteFromTheme: true }).scene
    expect(fromTheme.elements.some((e) => e.kind === 'swatch' && e.color === '#123456')).toBe(false)
  })

  it('reports leftovers and empty slots; locked items are not moved', () => {
    const s = emptyScene()
    const many = Array.from({ length: 12 }, (_, i) => img('logo', '', `logo${i}`))
    const locked = { ...img('furniture', 'sofa', 'locked'), locked: true }
    s.elements = [...many.map((m) => ({ ...m, segment: 'decor' as const, meta: { ...m.meta, category: "decor/vase" } })), locked]
    const r = applyTemplate(s, templateById('minimal-grid')!, deco, () => null)
    expect(r.unplaced.length).toBeGreaterThan(0)
    expect(r.emptySlots.length).toBeGreaterThan(0)
    expect(r.scene.elements.find((e) => e.id === locked.id)).toEqual(locked)
  })

  it('fitIntoSlot: circle mask makes a square, fill clears crop, label toggles', () => {
    const e = img('materials', 'marble/floor')
    const c = fitIntoSlot(e, { role: 'finish', x: 0, y: 0, w: 40, h: 30, mask: 'circle', label: true }, 1)
    expect(c.w).toBe(c.h); expect(c.mask).toBe('circle'); expect(c.label.visible).toBe(true)
    const f = fitIntoSlot(img('furniture', 'sofa'), { role: 'furniture', x: 10, y: 10, w: 40, h: 40 }, 0.5)
    expect(f.w).toBeCloseTo(20); expect(f.h).toBeCloseTo(40); expect(f.label.visible).toBe(false); expect(f.mask).toBe('none')
  })

  it('suggestion queries map roles to library segments', () => {
    const nat = themeByName('Modern Natural')!
    expect(suggestionQuery('hero', nat).segment).toBe('inspiration')
    expect(suggestionQuery('fabric', nat)).toMatchObject({ segment: 'materials', category: 'fabrics' })
    expect(suggestionQuery('finish', nat).category).toBe('marble')
    expect(suggestionQuery('wall', nat).category).toBe('paint')
    expect(suggestionQuery('flooring', deco).category).toBe('marble')
    expect(suggestionQuery('key', nat).segment).toBe('furniture')
    expect(suggestionQuery('lighting', nat).segment).toBe('lighting')
    expect(suggestionQuery('ceiling', nat).segment).toBe('lighting')
    expect(suggestionQuery('materials', nat).segment).toBe('materials')
  })
})

describe('theme apply', async () => {
  const { applyTheme, applyFonts, applyPalette, fillSlots, suggestionPlan, ALL_THEME_PARTS } = await import('@shared/themeApply')
  const { makeSwatch } = await import('@shared/elements')
  const jap = themeByName('Japandi')!

  it('applies every part: style, template, background, fonts', () => {
    const s = emptyScene(); s.elements = [makeText({ text: 'Big', fontSize: 12, fontFamily: 'Montserrat' }), makeText({ text: 'sig', fontFamily: 'Great Vibes', fontSize: 4 }), makeText({ text: 'small', fontSize: 3, fontFamily: 'Playfair Display' })]
    const r = applyTheme(s, jap, ALL_THEME_PARTS, () => 1)
    expect(r.scene.title.style).toBe('Japandi'); expect(r.scene.templateId).toBe('japandi-split'); expect(r.scene.background).toBe(jap.background)
    const texts = r.scene.elements.filter((e) => e.kind === 'text' && !e.name.startsWith('tpl:'))
    expect(texts.map((t) => (t.kind === 'text' ? t.fontFamily : ''))).toEqual([jap.fonts.title, jap.fonts.script, jap.fonts.body])
    expect(r.emptySlots.length).toBeGreaterThan(0)
  })

  it('respects unchecked parts', () => {
    const s = emptyScene(); s.background = '#000000'
    s.elements = [makeSwatch('#111111', { x: 10, y: 10, w: 10, h: 10 }), makeSwatch('#222222', { x: 25, y: 10, w: 10, h: 10 })]
    const none = applyTheme(s, jap, { palette: false, fonts: false, background: false, template: false, materials: false }, () => 1).scene
    expect(none.background).toBe('#000000'); expect(none.templateId).toBeNull(); expect(none.elements).toEqual(s.elements)
    const pal = applyTheme(s, jap, { palette: true, fonts: false, background: true, template: false, materials: false }, () => 1).scene
    expect(pal.background).toBe(jap.background)
    const sw = pal.elements.filter((e) => e.kind === 'swatch')
    expect(sw.map((e) => (e.kind === 'swatch' ? e.color : ''))).toEqual(jap.palette.map((p) => p.hex))
    expect(sw[2]!.x).toBe(40)
    const keepBg = applyTheme(s, jap, { palette: true, fonts: true, background: false, template: true, materials: false }, () => 1).scene
    expect(keepBg.background).toBe('#000000'); expect(keepBg.templateId).toBe('japandi-split')
    expect(applyPalette(emptyScene(), jap).elements).toHaveLength(0)
    expect(applyFonts(emptyScene(), jap).elements).toHaveLength(0)
  })

  it('suggestion plan walks categories per role and fillSlots inserts below template text', () => {
    const r = applyTheme(emptyScene(), jap, ALL_THEME_PARTS, () => 1)
    const plan = suggestionPlan(r.emptySlots, jap, 3)
    expect(plan).toHaveLength(3)
    const full = suggestionPlan(r.emptySlots, jap)
    const furn = full.filter((p) => p.slot.role === 'furniture').map((p) => p.query.category)
    expect(new Set(furn).size).toBe(furn.length)
    expect(full.find((p) => p.slot.role === 'furniture')!.query).toMatchObject({ category: 'sofa', style: 'Japandi' })
    expect(full.some((p) => p.slot.role === 'hero')).toBe(true)
    const asset = { id: 'a1', name: 'Oak', segment: 'materials', category: 'wood', subcategory: 'oak', code: '', supplier: '', finish: '', width: 100, height: 100, attrs: {} } as never
    const filled = fillSlots(r.scene, [{ slot: plan[0]!.slot, asset }])
    const idx = filled.elements.findIndex((e) => e.kind === 'image')
    const firstText = filled.elements.findIndex((e) => e.name.startsWith('tpl:') && e.segment !== 'background')
    expect(idx).toBeGreaterThanOrEqual(0); expect(idx).toBeLessThan(firstText)
  })
})
