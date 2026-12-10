import type { BoardElement, CustomSection, ImageElement, Layout, Scene, SlotRec, SwatchElement } from './scene'
import { THEME_DEFS, themeByName, type ThemeDef } from './themes'
import { applyTemplate, buildLayout, family, fitIntoSlot, isTemplateStatic, layoutRecord, MAX_CUSTOM_SECTIONS, paletteSwatches, roleAccepts, ROLE_ORDER, slotFamily, templateById, type Slot, type SlotRole } from './templates'
import { fitContain } from './geometry'

/**
 * Slot-aware editing: adding a library item to a templated board puts it into the matching section (filling an
 * empty slot or replacing what is there) instead of dropping a free item to drag and scale by hand.
 */

export type AspectOf = (assetId: string) => number | null

export const themeFor = (scene: Scene): ThemeDef =>
  themeByName(scene.title.style ?? '') ?? THEME_DEFS.find((t) => t.templateId === scene.templateId) ?? THEME_DEFS[0]!

/** The board's slots: stored when the template was applied; rebuilt for boards made before slots were stored. */
export function boardLayout(scene: Scene): Layout | null {
  if (scene.layout) return scene.layout
  const tpl = scene.templateId ? templateById(scene.templateId) : undefined
  return tpl ? layoutRecord(buildLayout(tpl, scene.orientation, themeFor(scene), scene.title, scene.customSections)) : null
}

const asSlot = (r: SlotRec): Slot => ({ ...r, role: r.role as SlotRole })
const center = (e: { x: number; y: number; w: number; h: number }): { x: number; y: number } => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 })
const inside = (p: { x: number; y: number }, s: SlotRec): boolean => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h
const smallest = (list: SlotRec[]): SlotRec | undefined => [...list].sort((a, b) => a.w * a.h - b.w * b.h)[0]

/** The slot a point (mm) falls in. */
export const slotAt = (layout: Layout, p: { x: number; y: number }): SlotRec | undefined => smallest(layout.slots.filter((s) => inside(p, s)))
/** The slot an element sits in (by its centre). */
export const slotOf = (layout: Layout, el: BoardElement): SlotRec | undefined => slotAt(layout, center(el))
/** The item currently shown in a slot (top-most image whose centre is inside it). */
export function occupantOf(scene: Scene, slot: SlotRec): ImageElement | undefined {
  const hits = scene.elements.filter((e): e is ImageElement => e.kind === 'image' && !e.hidden && inside(center(e), slot))
  return hits[hits.length - 1]
}

const accepts = (slot: SlotRec, el: ImageElement): boolean => roleAccepts(slot.role as SlotRole, el, slot.key)
const sameFamily = (slot: SlotRec, el: ImageElement): boolean => slot.role !== 'custom' && family(el.segment) !== null && slotFamily(slot.role as SlotRole) === family(el.segment)
const compatible = (a: ImageElement, b: ImageElement): boolean => a.segment === b.segment || (family(a.segment) !== null && family(a.segment) === family(b.segment))

/** Put `next` where `old` is: in its slot if it has one, otherwise in the same box. Keeps id, stacking order and lock/group state. */
export function replaceElement(scene: Scene, oldId: string, next: ImageElement, aspect: number | null): Scene {
  const old = scene.elements.find((e): e is ImageElement => e.id === oldId && e.kind === 'image')
  if (!old) return scene
  const layout = boardLayout(scene)
  const slot = layout ? slotOf(layout, old) : undefined
  let el: ImageElement
  if (slot) el = fitIntoSlot({ ...next, id: old.id, groupId: old.groupId }, asSlot(slot), aspect)
  else {
    const fill = next.segment === 'materials' || next.segment === 'inspiration' || old.mask !== 'none'
    const { w, h } = fill || !aspect ? { w: old.w, h: old.h } : fitContain(aspect, 1, old.w, old.h)
    el = { ...next, id: old.id, groupId: old.groupId, x: old.x + (old.w - w) / 2, y: old.y + (old.h - h), w, h, rotation: old.rotation, opacity: old.opacity, shadow: old.shadow, mask: old.mask, radius: old.radius, crop: null, label: { ...old.label } }
  }
  return { ...scene, elements: scene.elements.map((e) => (e.id === oldId ? el : e)) }
}

/** Insert a slot item below the template's headings/ornaments so they stay readable. */
function insertBelowStatics(scene: Scene, el: BoardElement): Scene {
  const i = scene.elements.findIndex((e) => isTemplateStatic(e) && e.segment !== 'background')
  const at = i < 0 ? scene.elements.length : i
  return { ...scene, elements: [...scene.elements.slice(0, at), el, ...scene.elements.slice(at)] }
}

export interface SlotPlacement { scene: Scene; mode: 'filled' | 'replaced'; elementId: string; replacedName?: string; slot: SlotRec }

/**
 * Place a new library item on a templated board:
 * 1. dropped on a slot → that slot; 2. a compatible item is selected → replace it; 3. an empty slot of the matching
 * section; 4. an empty slot of the same kind (object / material / image); 5. replace a sample (placeholder) item in a
 * matching section; 6. replace the longest-standing item in a matching section.
 * Returns null when the board has no slots or nothing fits (the caller then places the item freely).
 */
export function placeInLayout(scene: Scene, el: ImageElement, aspect: number | null, opts: { at?: { x: number; y: number }; selectedId?: string; isPlaceholder?: (assetId: string) => boolean } = {}): SlotPlacement | null {
  const layout = boardLayout(scene)
  if (!layout || !layout.slots.length) return null
  const s0: Scene = scene.layout ? scene : { ...scene, layout }
  const fill = (slot: SlotRec): SlotPlacement => {
    const occ = occupantOf(s0, slot)
    if (occ && !occ.locked) return { scene: replaceElement(s0, occ.id, el, aspect), mode: 'replaced', elementId: occ.id, replacedName: occ.name, slot }
    const placed = fitIntoSlot(el, asSlot(slot), aspect)
    return { scene: insertBelowStatics(s0, placed), mode: 'filled', elementId: placed.id, slot }
  }
  if (opts.at) {
    const slot = slotAt(layout, opts.at)
    return slot && (accepts(slot, el) || sameFamily(slot, el)) && !occupantOf(s0, slot)?.locked ? fill(slot) : null
  }
  const sel = opts.selectedId ? s0.elements.find((e): e is ImageElement => e.id === opts.selectedId && e.kind === 'image') : undefined
  if (sel && !sel.locked && compatible(sel, el)) {
    const slot = slotOf(layout, sel)
    return { scene: replaceElement(s0, sel.id, el, aspect), mode: 'replaced', elementId: sel.id, replacedName: sel.name, slot: slot ?? { id: '', role: 'key', x: sel.x, y: sel.y, w: sel.w, h: sel.h } }
  }
  const byPriority = [...layout.slots].sort((a, b) => ROLE_ORDER.indexOf(a.role as SlotRole) - ROLE_ORDER.indexOf(b.role as SlotRole))
  const matching = byPriority.filter((s) => accepts(s, el))
  const kin = byPriority.filter((s) => !accepts(s, el) && sameFamily(s, el))
  const free = (s: SlotRec): boolean => !occupantOf(s0, s)
  const emptySlot = matching.find(free) ?? kin.find(free)
  if (emptySlot) return fill(emptySlot)
  const unlocked = (s: SlotRec): boolean => !occupantOf(s0, s)!.locked
  const sample = [...matching, ...kin].find((s) => unlocked(s) && opts.isPlaceholder?.(occupantOf(s0, s)!.assetId))
  if (sample) return fill(sample)
  const order = new Map(s0.elements.map((e, i) => [e.id, i]))
  const oldest = (list: SlotRec[]): SlotRec | undefined => list.filter(unlocked).sort((a, b) => order.get(occupantOf(s0, a)!.id)! - order.get(occupantOf(s0, b)!.id)!)[0]
  const target = oldest(matching) ?? oldest(kin)
  if (!target) return null
  const r = fill(target)
  // the replacement counts as the newest item, so the next click replaces the next-oldest slot, not this one again
  const moved = r.scene.elements.find((e) => e.id === r.elementId)!
  return { ...r, scene: insertBelowStatics({ ...r.scene, elements: r.scene.elements.filter((e) => e !== moved) }, moved) }
}

/**
 * Palette edits on a board: a whole palette replaces the current swatches in the palette area (or where the current
 * swatches are); a single colour replaces the selected swatch, else joins the palette (max 8; when full it replaces
 * the last colour).
 */
/** The board palette: unlocked swatches of the first palette (one group), leaving locked or separate swatches alone. */
function paletteOf(scene: Scene): SwatchElement[] {
  const sw = scene.elements.filter((e): e is SwatchElement => e.kind === 'swatch' && !e.locked)
  const gid = sw[0]?.groupId
  return gid ? sw.filter((s) => s.groupId === gid) : sw.filter((s) => !s.groupId)
}
export function setPalette(scene: Scene, colors: { hex: string; name: string }[], opts: { showHex?: boolean } = {}): Scene {
  const current = paletteOf(scene)
  const area = boardLayout(scene)?.palette ?? (current.length ? areaFromSwatches(current) : null)
  if (!area) return scene
  const next = paletteSwatches(colors.slice(0, 8), { ...area, hex: opts.showHex ?? (current.length ? current.every((s) => s.showHex) : area.hex) }, current)
  const old = new Set<BoardElement>(current)
  const rest = scene.elements.filter((e) => !old.has(e))
  const gid = next[0]?.groupId
  const groups = gid && !scene.groups.some((g) => g.id === gid) ? [...scene.groups, { id: gid, name: 'Palette' }] : scene.groups
  return { ...scene, elements: [...rest, ...next], groups }
}
export function addColor(scene: Scene, color: { hex: string; name: string }, selectedId?: string): Scene {
  const sel = scene.elements.find((e): e is SwatchElement => e.kind === 'swatch' && e.id === selectedId && !e.locked)
  if (sel) return { ...scene, elements: scene.elements.map((e) => (e.id === sel.id ? { ...sel, color: color.hex, colorName: color.name } : e)) }
  const colors = paletteOf(scene).map((s) => ({ hex: s.color, name: s.colorName }))
  if (colors.length >= 8) colors[7] = color; else colors.push(color)
  return setPalette(scene, colors)
}
function areaFromSwatches(sw: SwatchElement[]): NonNullable<Layout['palette']> {
  const x0 = Math.min(...sw.map((s) => s.x)), x1 = Math.max(...sw.map((s) => s.x + s.w))
  const d = sw[0]!.w
  // room for the full 8 colours, keeping the current spacing
  const step = sw.length > 1 ? (x1 - x0 - d) / (sw.length - 1) : d + 6
  return { x: x0, y: sw[0]!.y, w: Math.max(x1 - x0, 8 * d + 7 * Math.max(3, step - d)), d, shape: sw[0]!.shape, hex: sw[0]!.showHex, names: sw[0]!.showName }
}

/**
 * Re-flow the board after custom sections change: slots of the shared band narrow, custom sections get their own
 * slots and heading, and items move with their slot. Everything else stays where it is, including text edits.
 */
export function relayout(scene: Scene, aspectOf: AspectOf): Scene {
  const tpl = scene.templateId ? templateById(scene.templateId) : undefined
  if (!tpl) return scene
  const theme = themeFor(scene)
  // boards from before stable template ids: re-apply the template (also restores its slots)
  if (!scene.layout && !scene.elements.some((e) => /^tpl-\d+$/.test(e.id))) return applyTemplate(scene, tpl, theme, aspectOf).scene
  const old = boardLayout(scene)!
  const L = buildLayout(tpl, scene.orientation, theme, scene.title, scene.customSections)
  const next = layoutRecord(L)
  const byId = new Map(next.slots.map((s) => [s.id, s]))
  const statics = new Map(L.statics.map((e) => [e.id, e]))
  const elements: BoardElement[] = []
  for (const e of scene.elements) {
    if (isTemplateStatic(e)) {
      const n = statics.get(e.id)
      if (!n) continue // heading of a removed custom section
      statics.delete(e.id)
      elements.push(n.kind === 'text' && e.kind === 'text' ? { ...e, x: n.x, y: n.y, w: n.w, h: n.h, fontSize: e.id.startsWith('tpl-c-') ? n.fontSize : e.fontSize } : { ...e, x: n.x, y: n.y, w: n.w, h: n.h } as BoardElement)
      continue
    }
    if (e.kind === 'image' && !e.locked) {
      const s = slotOf(old, e)
      if (s) {
        const ns = byId.get(s.id)
        if (!ns) { if (s.role === 'custom') continue; elements.push(e); continue } // items of a removed custom section go with it
        if (ns.x !== s.x || ns.y !== s.y || ns.w !== s.w || ns.h !== s.h) { elements.push(fitIntoSlot(e, asSlot(ns), aspectOf(e.assetId))); continue }
      }
    }
    elements.push(e)
  }
  // new statics (custom headings) go in front of the items
  const sw = elements.findIndex((e) => e.kind === 'swatch')
  const added = [...statics.values()]
  if (sw < 0) elements.push(...added); else elements.splice(sw, 0, ...added)
  return { ...scene, elements, layout: next }
}

export function addCustomSection(scene: Scene, section: CustomSection, aspectOf: AspectOf): Scene {
  if (scene.customSections.some((c) => c.key === section.key) || scene.customSections.length >= MAX_CUSTOM_SECTIONS) return scene
  return relayout({ ...scene, customSections: [...scene.customSections, section] }, aspectOf)
}
export function removeCustomSection(scene: Scene, key: string, aspectOf: AspectOf): Scene {
  return relayout({ ...scene, customSections: scene.customSections.filter((c) => c.key !== key) }, aspectOf)
}
/** Items that sit in a custom section (removed with it). */
export const itemsInSection = (scene: Scene, key: string): ImageElement[] => {
  const layout = boardLayout(scene)
  if (!layout) return []
  const slots = layout.slots.filter((s) => s.role === 'custom' && s.key === key)
  return scene.elements.filter((e): e is ImageElement => e.kind === 'image' && !e.locked && slots.some((s) => inside(center(e), s)))
}
