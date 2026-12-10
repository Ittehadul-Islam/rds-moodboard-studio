import type { Scene } from './scene'
import type { ThemeDef } from './themes'
import type { Asset } from './library'
import { applyTemplate, fitIntoSlot, suggestionQuery, templateById, type Slot } from './templates'
import { makeImage, emptyMeta } from './elements'

export interface ThemeApplyOptions { palette: boolean; fonts: boolean; background: boolean; template: boolean; materials: boolean }
export const ALL_THEME_PARTS: ThemeApplyOptions = { palette: true, fonts: true, background: true, template: true, materials: true }

const SCRIPT_FONTS = new Set(['Great Vibes'])

/** Re-type user text: script stays script, large text becomes the title face, everything else body. */
export function applyFonts(scene: Scene, t: ThemeDef): Scene {
  return {
    ...scene,
    elements: scene.elements.map((e) => {
      if (e.kind !== 'text' || e.id.startsWith('tpl-') || e.id.startsWith('brand-')) return e
      const fontFamily = SCRIPT_FONTS.has(e.fontFamily) ? t.fonts.script : e.fontSize >= 8 ? t.fonts.title : t.fonts.body
      return { ...e, fontFamily }
    })
  }
}

/** Replace (or add) the palette swatches with the theme palette, keeping their position/group if present. */
export function applyPalette(scene: Scene, t: ThemeDef): Scene {
  const sw = scene.elements.filter((e) => e.kind === 'swatch')
  if (!sw.length) return scene // template step (or palette panel) creates them
  const first = sw[0]!
  const step = sw.length > 1 ? sw[1]!.x - first.x : first.w + 6
  const rest = scene.elements.filter((e) => e.kind !== 'swatch')
  const next = t.palette.map((p, i) => ({ ...(sw[i] ?? { ...first, id: `${first.id}_${i}` }), color: p.hex, colorName: p.name, x: first.x + i * step, y: first.y }))
  return { ...scene, elements: [...rest, ...next] }
}

export interface ThemeResult { scene: Scene; emptySlots: Slot[]; placed: number }

/** Apply the chosen parts of a theme. Library suggestions are added separately (they need the DB). */
export function applyTheme(scene: Scene, t: ThemeDef, opts: ThemeApplyOptions, aspectOf: (assetId: string) => number | null): ThemeResult {
  let s: Scene = { ...scene, title: { ...scene.title, style: t.name } }
  let emptySlots: Slot[] = []
  let placed = 0
  if (opts.template) {
    const tpl = templateById(t.templateId)
    if (tpl) {
      const bg = s.background
      const r = applyTemplate(s, tpl, t, aspectOf, { paletteFromTheme: opts.palette })
      s = opts.background ? r.scene : { ...r.scene, background: bg }
      emptySlots = r.emptySlots; placed = r.placed
    }
  } else if (opts.palette) s = applyPalette(s, t)
  if (opts.background && !opts.template) s = { ...s, background: t.background }
  if (opts.fonts) s = applyFonts(s, t)
  return { scene: s, emptySlots, placed }
}

/** Library queries to run for empty material/object slots (at most `max`), in slot order. */
export function suggestionPlan(emptySlots: Slot[], t: ThemeDef, max = 40): { slot: Slot; query: ReturnType<typeof suggestionQuery> }[] {
  const seen = new Map<string, number>()
  return emptySlots.filter((s) => s.role !== 'logo').slice(0, max).map((slot) => {
    const rk = `${slot.role}:${slot.key ?? ''}`
    const n = seen.get(rk) ?? 0
    seen.set(rk, n + 1)
    return { slot, query: suggestionQuery(slot.role, t, n, slot.key) }
  })
}

/** Place suggested assets into their slots. */
export function fillSlots(scene: Scene, fills: { slot: Slot; asset: Asset }[]): Scene {
  const els = fills.map(({ slot, asset: a }) => fitIntoSlot(
    makeImage(a.id, a.name, a.segment, { meta: emptyMeta({ code: a.code, supplier: a.supplier, finish: a.finish, category: [a.segment, a.category, a.subcategory].filter(Boolean).join('/'), colorTemp: (a.attrs.colorTemp ?? '') as never }) }),
    slot, a.width && a.height ? a.width / a.height : null))
  const firstFront = scene.elements.findIndex((e) => e.id.startsWith('tpl-') && e.segment !== 'background')
  const at = firstFront < 0 ? scene.elements.length : firstFront
  return { ...scene, elements: [...scene.elements.slice(0, at), ...els, ...scene.elements.slice(at)] }
}
