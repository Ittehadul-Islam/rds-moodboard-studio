import { nanoid } from 'nanoid'
import type { BoardElement, CustomSection, ImageElement, Layout, Mask, Scene, SwatchElement, TextElement } from './scene'
import { makeOrnament, makeShape, makeSwatch, makeText } from './elements'
import { fitContain } from './geometry'
import { pageSizeMm, type Orientation } from './units'
import type { ThemeDef } from './themes'

/** What a slot accepts. Matched against an image element's segment + meta.category ("segment/category/sub"). */
export type SlotRole = 'hero' | 'inspiration' | 'furniture' | 'lighting' | 'decor' | 'materials' | 'flooring' | 'wall' | 'ceiling' | 'fabric' | 'finish' | 'key' | 'logo' | 'custom'
/** `id` is stable for a given template + custom sections; `key` names the custom section of a "custom" slot. */
export interface Slot { id?: string; role: SlotRole; key?: string; x: number; y: number; w: number; h: number; mask?: Mask; label?: boolean; radius?: number }
export interface TemplateLayout { statics: BoardElement[]; slots: Slot[]; palette: { x: number; y: number; w: number; d: number; shape: 'circle' | 'rect'; hex: boolean; names?: boolean } | null; background: string }
export interface TemplateDef { id: string; name: string; description: string; build: (o: Orientation, t: ThemeDef, title: Scene['title']) => TemplateLayout }

/** Space kept free at the page bottom for the brand title block / footer. */
export const BOTTOM_RESERVE = 22
/** id prefix for template-generated statics (so re-applying a template replaces them) */
export const TPL_PREFIX = 'tpl-'
export const isTemplateStatic = (e: { id: string }): boolean => e.id.startsWith(TPL_PREFIX)
// statics get ids that are stable across rebuilds of the same template (tpl-1, tpl-2, …), so a re-layout can
// move them without losing the user's edits to their text or colour
let tplSeq = 0
const tid = (): string => `${TPL_PREFIX}${++tplSeq}`

export function roleAccepts(role: SlotRole, el: ImageElement, key?: string): boolean {
  const [seg = el.segment, cat = '', sub = ''] = el.meta.category ? el.meta.category.split('/') : [el.segment]
  switch (role) {
    case 'custom': return seg === 'custom' && (!key || cat === key)
    case 'hero': case 'inspiration': return seg === 'inspiration'
    case 'furniture': return seg === 'furniture'
    case 'lighting': return seg === 'lighting'
    case 'decor': return seg === 'decor'
    case 'logo': return seg === 'logo'
    case 'materials': return seg === 'materials'
    case 'fabric': return seg === 'materials' && cat === 'fabrics'
    case 'flooring': return seg === 'materials' && (sub === 'floor' || cat === 'wood')
    case 'wall': return seg === 'materials' && (cat === 'wall-panel' || cat === 'paint' || sub === 'wall' || sub === 'feature-wall')
    case 'finish': return seg === 'materials' && ['cabinet-finish', 'handles', 'glass', 'marble'].includes(cat)
    case 'ceiling': return (seg === 'inspiration' && cat === 'ceiling') || (seg === 'lighting' && (cat === 'cove-profile' || cat === 'downlight' || cat === 'chandelier'))
    case 'key': return seg === 'furniture' || seg === 'lighting' || seg === 'decor' || seg === 'materials'
  }
}
// specific roles are filled before generic ones so items land in the most meaningful slot
const ROLE_FAMILY: Record<SlotRole, 'object' | 'material' | 'image' | 'logo'> = {
  hero: 'image', inspiration: 'image', ceiling: 'image', furniture: 'object', lighting: 'object', decor: 'object', key: 'object',
  materials: 'material', flooring: 'material', wall: 'material', fabric: 'material', finish: 'material', logo: 'logo', custom: 'logo'
}
export const slotFamily = (role: SlotRole): 'object' | 'material' | 'image' | 'logo' => ROLE_FAMILY[role]
export const family = (seg: string): 'object' | 'material' | 'image' | null =>
  seg === 'furniture' || seg === 'lighting' || seg === 'decor' ? 'object' : seg === 'materials' ? 'material' : seg === 'inspiration' ? 'image' : null
export const ROLE_ORDER: SlotRole[] = ['logo', 'custom', 'hero', 'ceiling', 'fabric', 'flooring', 'wall', 'finish', 'lighting', 'furniture', 'decor', 'materials', 'inspiration', 'key']

// ---------- building blocks ----------
type B = { x: number; y: number; w: number; h: number }
const heading = (text: string, b: B, t: ThemeDef, align: TextElement['align'] = 'left', size = 4.2): TextElement =>
  makeText({ id: tid(), name: `${text}`, text, x: b.x, y: b.y, w: b.w, h: b.h, fontFamily: t.fonts.title, fontSize: size, fontStyle: 'normal', align, letterSpacing: size * 0.18, color: t.ink, segment: 'text' })
const title = (text: string, b: B, t: ThemeDef, size: number, align: TextElement['align'] = 'left'): TextElement =>
  makeText({ id: tid(), name: `Title`, text, x: b.x, y: b.y, w: b.w, h: b.h, fontFamily: t.fonts.title, fontSize: size, fontStyle: 'bold', align, letterSpacing: size * 0.04, color: t.ink })
const script = (text: string, b: B, t: ThemeDef, size: number, align: TextElement['align'] = 'left'): TextElement =>
  makeText({ id: tid(), name: `Subtitle`, text, x: b.x, y: b.y, w: b.w, h: b.h, fontFamily: t.fonts.script, fontSize: size, align, color: t.accent })
const body = (text: string, b: B, t: ThemeDef, size = 3.3, align: TextElement['align'] = 'left'): TextElement =>
  makeText({ id: tid(), name: `Description`, text, x: b.x, y: b.y, w: b.w, h: b.h, fontFamily: t.fonts.body, fontSize: size, align, lineHeight: 1.5, color: t.ink })
const panel = (b: B, fill: string, name = 'Panel'): BoardElement => makeShape('rect', { id: tid(), name: `${name}`, ...b, fill, segment: 'background' })
const divider = (key: string, b: B, color: string): BoardElement => makeOrnament(key, { id: tid(), name: `Divider`, ...b, color })
const grid = (b: B, cols: number, rows: number, gap: number, role: SlotRole, extra: Partial<Slot> = {}): Slot[] => {
  const cw = (b.w - gap * (cols - 1)) / cols, rh = (b.h - gap * (rows - 1)) / rows
  return Array.from({ length: cols * rows }, (_, i) => ({ role, x: b.x + (i % cols) * (cw + gap), y: b.y + Math.floor(i / cols) * (rh + gap), w: cw, h: rh, ...extra }))
}
const describe = (t: ThemeDef): string => `${t.name} — ${t.tagline.toLowerCase()}. A curated scheme of materials, furniture and light, composed for this space.`

function frame(o: Orientation): { W: number; H: number; m: number; F: (fx: number, fy: number, fw: number, fh: number) => B } {
  const { w: W, h: H } = pageSizeMm(o)
  const m = 12
  const cw = W - 2 * m, ch = H - m - BOTTOM_RESERVE
  return { W, H, m, F: (fx, fy, fw, fh) => ({ x: m + fx * cw, y: m + fy * ch, w: fw * cw, h: fh * ch }) }
}

// ---------- the six templates ----------
export const TEMPLATES: TemplateDef[] = [
  {
    id: 'art-deco-collage', name: 'Art Deco Collage', description: 'Layered collage with labelled sections: palette, furniture, wall treatment, ceiling, flooring, materials, decor.',
    build: (o, t, ti) => {
      const { F } = frame(o)
      const s: BoardElement[] = [
        title((ti.style || t.name).toUpperCase(), F(0, 0, 0.42, 0.07), t, 16),
        script(t.tagline.replace(/ · /g, ' • '), F(0, 0.075, 0.42, 0.035), t, 5.4),
        body(describe(t), F(0, 0.115, 0.36, 0.08), t, 3),
        heading('COLOR PALETTE', F(0.48, 0, 0.3, 0.02), t),
        heading('FURNITURE', F(0.36, 0.14, 0.3, 0.02), t),
        heading('WALL TREATMENT', F(0.36, 0.47, 0.3, 0.02), t), heading('CEILING', F(0.72, 0.47, 0.28, 0.02), t),
        heading('FLOORING', F(0.36, 0.71, 0.3, 0.02), t), heading('MATERIALS', F(0.6, 0.71, 0.2, 0.02), t), heading('DECOR & DETAILS', F(0.81, 0.71, 0.19, 0.02), t, 'left', 3.6),
        makeOrnament('deco-fan', { id: tid(), name: `Motif`, ...F(0.86, 0, 0.14, 0.07), color: t.accent }),
        divider('deco-border', F(0.12, 0.965, 0.76, 0.035), t.accent),
        script('Bold shapes\nLuxurious materials\nElegant spaces', F(0, 0.88, 0.3, 0.08), t, 5)
      ]
      const slots: Slot[] = [
        { role: 'hero', ...F(0, 0.21, 0.33, 0.24) }, { role: 'inspiration', ...F(0, 0.46, 0.33, 0.2) }, { role: 'inspiration', ...F(0, 0.67, 0.33, 0.2) },
        ...grid(F(0.36, 0.165, 0.64, 0.29), 4, 2, 4, 'furniture', { label: true }),
        ...grid(F(0.36, 0.495, 0.34, 0.2), 3, 1, 3, 'wall', { label: true }),
        ...grid(F(0.72, 0.495, 0.28, 0.2), 2, 1, 3, 'ceiling', { label: true }),
        ...grid(F(0.36, 0.735, 0.23, 0.22), 2, 1, 3, 'flooring', { label: true }),
        ...grid(F(0.6, 0.735, 0.2, 0.22), 2, 2, 3, 'materials', { label: true }),
        ...grid(F(0.81, 0.735, 0.19, 0.22), 2, 2, 3, 'decor', { label: true })
      ]
      const pb = F(0.48, 0.03, 0.36, 0.09)
      return { statics: s, slots, palette: { x: pb.x, y: pb.y, w: pb.w, d: 15, shape: 'circle', hex: false }, background: t.background }
    }
  },
  {
    id: 'elegant-classic', name: 'Elegant Classic', description: 'Hero image, palette with HEX codes, materials & textures, key elements, finishes and ambience.',
    build: (o, t, ti) => {
      const { F } = frame(o)
      const s: BoardElement[] = [
        title('MOOD BOARD', F(0, 0.02, 0.43, 0.06), t, 15, 'center'),
        script(`${ti.style || t.name} ${ti.space || 'Living Room'}`, F(0, 0.09, 0.43, 0.05), t, 9, 'center'),
        heading(t.tagline.toUpperCase().replace(/ · /g, '. '), F(0, 0.155, 0.43, 0.02), t, 'center', 3),
        body(describe(t), F(0.03, 0.185, 0.37, 0.07), t, 3.3, 'center'),
        heading('COLOR PALETTE', F(0, 0.27, 0.43, 0.02), t, 'center'),
        divider('flourish', F(0.08, 0.385, 0.27, 0.02), t.accent),
        heading('MATERIALS & TEXTURES', F(0, 0.425, 0.47, 0.02), t, 'center'),
        heading('KEY ELEMENTS', F(0.5, 0.425, 0.5, 0.02), t, 'center'),
        makeShape('line', { id: tid(), name: `Rule`, ...F(0.485, 0.425, 0.002, 0.18), fill: t.accent, h: 0.3 }),
        panel(F(0.81, 0.66, 0.19, 0.2), shade(t.background, -0.05), 'Quote panel'),
        makeOrnament('quote', { id: tid(), name: `Quote mark`, ...F(0.87, 0.68, 0.07, 0.03), color: t.accent }),
        body('Design is not just what it looks like and feels like. Design is how it works.', F(0.83, 0.72, 0.15, 0.12), t, 3.6, 'center'),
        heading('STYLE', F(0, 0.885, 0.18, 0.02), t, 'center'), body(`${ti.style || t.name}\nwith a touch of\nContemporary Luxury`, F(0, 0.91, 0.18, 0.07), t, 3.4, 'center'),
        heading('FINISHES', F(0.2, 0.885, 0.42, 0.02), t, 'center'), heading('AMBIENCE', F(0.66, 0.885, 0.34, 0.02), t, 'center'),
        makeOrnament('sunburst', { id: tid(), name: `Ambience icon`, ...F(0.69, 0.915, 0.05, 0.035), color: t.accent }), body('WARM LIGHTING', F(0.66, 0.955, 0.11, 0.02), t, 2.4, 'center'),
        makeOrnament('corner', { id: tid(), name: `Ambience icon`, ...F(0.8, 0.915, 0.05, 0.035), color: t.accent }), body('LAYERED TEXTURES', F(0.77, 0.955, 0.11, 0.02), t, 2.4, 'center'),
        makeOrnament('leaf', { id: tid(), name: `Ambience icon`, ...F(0.9, 0.915, 0.08, 0.035), color: t.accent }), body('REFINED DETAILS', F(0.88, 0.955, 0.12, 0.02), t, 2.4, 'center')
      ]
      const slots: Slot[] = [
        { role: 'hero', ...F(0.45, 0, 0.55, 0.41) },
        ...grid(F(0, 0.45, 0.47, 0.17), 6, 1, 1.5, 'materials', { label: true }),
        ...grid(F(0.5, 0.45, 0.5, 0.17), 5, 1, 3, 'key', { label: true }),
        ...grid(F(0, 0.66, 0.8, 0.2), 4, 1, 1.5, 'inspiration'),
        ...grid(F(0.22, 0.91, 0.4, 0.06), 5, 1, 6, 'finish', { mask: 'circle', label: true })
      ]
      const pb = F(0.02, 0.3, 0.39, 0.07)
      return { statics: s, slots, palette: { x: pb.x, y: pb.y, w: pb.w, d: 17, shape: 'circle', hex: true }, background: t.background }
    }
  },
  {
    id: 'modern-natural', name: 'Modern Natural', description: 'Key-elements column, hero image, material strip, lighting / fabric / inspiration grids.',
    build: (o, t, ti) => {
      const { F } = frame(o)
      const s: BoardElement[] = [
        title((ti.style || t.name).toUpperCase(), F(0.1, 0, 0.8, 0.04), t, 12, 'center'),
        script('Elegance', F(0.1, 0.04, 0.8, 0.05), t, 14, 'center'),
        divider('line-diamond', F(0.3, 0.095, 0.4, 0.01), t.accent),
        body(describe(t), F(0.2, 0.11, 0.6, 0.05), t, 3.3, 'center'),
        panel(F(0, 0.17, 0.2, 0.42), shade(t.background, -0.04), 'Key panel'),
        heading('KEY ELEMENTS', F(0.01, 0.18, 0.18, 0.02), t, 'center', 3.6),
        heading('COLOR PALETTE', F(0.01, 0.53, 0.18, 0.02), t, 'center', 3.4),
        heading('FURNITURE & DECOR', F(0, 0.6, 0.4, 0.02), t, 'left', 3.6),
        heading('MATERIAL & FINISHES', F(0, 0.745, 0.4, 0.02), t, 'left', 3.6),
        heading('LIGHTING CONCEPT', F(0, 0.835, 0.3, 0.02), t, 'left', 3.4),
        heading('TEXTURES & FABRICS', F(0.34, 0.835, 0.3, 0.02), t, 'left', 3.4),
        heading('INSPIRATION DETAILS', F(0.67, 0.835, 0.33, 0.02), t, 'left', 3.4),
        heading((ti.style ? t.tagline : t.tagline).toUpperCase().replace(/ · /g, '   |   '), F(0, 0.985, 1, 0.015), t, 'center', 2.6)
      ]
      const slots: Slot[] = [
        ...grid(F(0.02, 0.21, 0.07, 0.31), 1, 5, 2.5, 'key', { mask: 'circle' }),
        { role: 'hero', ...F(0.215, 0.17, 0.785, 0.42) },
        ...grid(F(0, 0.625, 1, 0.11), 5, 1, 4, 'furniture', { label: true }),
        ...grid(F(0, 0.77, 1, 0.055), 6, 1, 3, 'materials', { label: true }),
        ...grid(F(0, 0.862, 0.31, 0.11), 2, 2, 2.5, 'lighting', { label: true }),
        ...grid(F(0.34, 0.862, 0.3, 0.11), 2, 2, 2.5, 'fabric', { label: true }),
        ...grid(F(0.67, 0.862, 0.33, 0.11), 2, 2, 2.5, 'inspiration')
      ]
      const pb = F(0.015, 0.555, 0.17, 0.03)
      return { statics: s, slots, palette: { x: pb.x, y: pb.y, w: pb.w, d: 7, shape: 'circle', hex: false, names: false }, background: t.background }
    }
  },
  {
    id: 'minimal-grid', name: 'Minimal Grid', description: 'Calm 3×3 grid of labelled items with a slim title and palette band.',
    build: (o, t, ti) => {
      const { F } = frame(o)
      const s: BoardElement[] = [
        title((ti.space || ti.style || t.name).toUpperCase(), F(0, 0, 0.7, 0.05), t, 12),
        heading([ti.style || t.name, ti.project].filter(Boolean).join('  ·  ').toUpperCase(), F(0, 0.055, 0.7, 0.02), t, 'left', 3.2),
        makeShape('line', { id: tid(), name: `Rule`, ...F(0, 0.085, 1, 0.001), fill: t.ink, h: 0.25 })
      ]
      const slots: Slot[] = [
        { role: 'hero', ...F(0, 0.1, 0.655, 0.36) }, ...grid(F(0.675, 0.1, 0.325, 0.36), 1, 2, 4, 'materials', { label: true }),
        ...grid(F(0, 0.5, 1, 0.38), 3, 2, 5, 'key', { label: true })
      ]
      const pb = F(0, 0.92, 0.6, 0.06)
      return { statics: s, slots, palette: { x: pb.x, y: pb.y, w: pb.w, d: 13, shape: 'rect', hex: true }, background: t.background }
    }
  },
  {
    id: 'japandi-split', name: 'Japandi Split', description: 'Tall arched hero on the left; title, palette, materials and furniture on the right.',
    build: (o, t, ti) => {
      const { F } = frame(o)
      const s: BoardElement[] = [
        title((ti.style || t.name).toUpperCase(), F(0.5, 0.02, 0.5, 0.05), t, 13),
        script(ti.space || 'Calm living', F(0.5, 0.075, 0.5, 0.045), t, 9),
        body(describe(t), F(0.5, 0.13, 0.48, 0.07), t, 3.2),
        heading('PALETTE', F(0.5, 0.22, 0.5, 0.02), t), heading('MATERIALS', F(0.5, 0.33, 0.5, 0.02), t),
        heading('FURNITURE', F(0.5, 0.62, 0.5, 0.02), t), heading('LIGHT & DECOR', F(0.5, 0.82, 0.5, 0.02), t),
        divider('leaf', F(0.05, 0.93, 0.3, 0.05), t.accent)
      ]
      const slots: Slot[] = [
        { role: 'hero', ...F(0, 0, 0.46, 0.9), mask: 'arch' },
        ...grid(F(0.5, 0.355, 0.5, 0.25), 3, 2, 3, 'materials', { label: true }),
        ...grid(F(0.5, 0.645, 0.5, 0.16), 3, 1, 3, 'furniture', { label: true }),
        ...grid(F(0.5, 0.845, 0.5, 0.15), 3, 1, 3, 'key', { label: true })
      ]
      const pb = F(0.5, 0.245, 0.5, 0.06)
      return { statics: s, slots, palette: { x: pb.x, y: pb.y, w: pb.w, d: 14, shape: 'circle', hex: true }, background: t.background }
    }
  },
  {
    id: 'hero-strip', name: 'Hero + Strip', description: 'Full-width hero with a title band, a material strip and furniture/lighting rows.',
    build: (o, t, ti) => {
      const { F } = frame(o)
      const s: BoardElement[] = [
        panel(F(0, 0.39, 1, 0.07), t.ink, 'Title band'),
        makeText({ id: tid(), name: `Title`, text: [(ti.style || t.name).toUpperCase(), ti.space?.toUpperCase()].filter(Boolean).join('  ·  '), ...F(0.03, 0.405, 0.94, 0.04), fontFamily: t.fonts.title, fontSize: 9, fontStyle: 'bold', letterSpacing: 1, color: t.background, align: 'center' }),
        heading('MATERIALS & FINISHES', F(0, 0.48, 0.5, 0.02), t), heading('FURNITURE', F(0, 0.64, 0.5, 0.02), t), heading('LIGHTING & DECOR', F(0, 0.8, 0.5, 0.02), t)
      ]
      const slots: Slot[] = [
        { role: 'hero', ...F(0, 0, 1, 0.38) },
        ...grid(F(0, 0.505, 1, 0.11), 6, 1, 3, 'materials', { label: true }),
        ...grid(F(0, 0.665, 1, 0.12), 5, 1, 4, 'furniture', { label: true }),
        ...grid(F(0, 0.825, 0.7, 0.13), 4, 1, 4, 'key', { label: true })
      ]
      const pb = F(0.72, 0.84, 0.28, 0.1)
      return { statics: s, slots, palette: { x: pb.x, y: pb.y, w: pb.w, d: 11, shape: 'circle', hex: true }, background: t.background }
    }
  }
]

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16)
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)))
  return `#${((1 << 24) | (f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1)}`
}
export const templateById = (id: string): TemplateDef | undefined => TEMPLATES.find((t) => t.id === id)

export const MAX_CUSTOM_SECTIONS = 3
const DONOR_SKIP = new Set<SlotRole>(['hero', 'inspiration', 'logo', 'ceiling', 'custom'])

/**
 * Build a template's layout with stable ids, making room for custom sections: the template's largest item
 * section (by area; not hero/inspiration) shares its band with the new sections — its cells narrow and the custom
 * sections take the remaining columns on the same rows, with a heading styled like the section's own. Everything
 * else on the page keeps its place, so the composition stays as designed.
 */
export function buildLayout(tpl: TemplateDef, o: Orientation, t: ThemeDef, ti: Scene['title'], extras: CustomSection[] = []): TemplateLayout {
  tplSeq = 0
  const L = tpl.build(o, t, ti)
  L.slots = L.slots.map((sl, i) => ({ ...sl, id: `s${i}` }))
  if (extras.length) addCustomSections(L, extras.slice(0, MAX_CUSTOM_SECTIONS), t)
  return L
}

function addCustomSections(L: TemplateLayout, extras: CustomSection[], t: ThemeDef): void {
  // contiguous runs of the same role = one section (each template builds a section with one grid() call)
  const groups: Slot[][] = []
  for (const sl of L.slots) { const g = groups[groups.length - 1]; if (g && g[0]!.role === sl.role) g.push(sl); else groups.push([sl]) }
  const area = (g: Slot[]): number => g.reduce((a, s) => a + s.w * s.h, 0)
  const donor = groups.filter((g) => !DONOR_SKIP.has(g[0]!.role) && !g.some((s) => s.mask === 'circle')).sort((a, b) => area(b) - area(a))[0]
  if (!donor) return
  const r = (v: number): number => Math.round(v * 100) / 100
  const rows = [...new Set(donor.map((s) => r(s.y)))].sort((a, b) => a - b).map((y) => donor.filter((s) => r(s.y) === y).sort((a, b) => a.x - b.x))
  const c = Math.max(...rows.map((row) => row.length))
  const first = rows[0]!
  const g = first.length > 1 ? first[1]!.x - first[0]!.x - first[0]!.w : 3
  const x0 = Math.min(...donor.map((s) => s.x)), x1 = Math.max(...donor.map((s) => s.x + s.w)), y0 = Math.min(...donor.map((s) => s.y))
  const k = extras.length, m = c >= 4 ? 2 : 1, sg = Math.max(g, 6)
  const cell = (x1 - x0 - (c - 1) * g - k * (m - 1) * g - k * sg) / (c + k * m)
  for (const row of rows) row.forEach((s, j) => { s.x = x0 + j * (cell + g); s.w = cell })
  const dx1 = x0 + c * cell + (c - 1) * g
  // the section's heading: a template text just above the band, starting at (or before) its left edge
  const head = L.statics.find((e): e is TextElement => e.kind === 'text' && e.y + e.h <= y0 + 1 && e.y + e.h >= y0 - 12 && e.x <= x0 + 6 && e.x + e.w > x0 + 6)
  if (head) {
    if (head.align === 'center') { head.x = x0; head.w = dx1 - x0 } else head.w = Math.max(10, Math.min(head.w, dx1 - head.x))
  }
  const secW = m * cell + (m - 1) * g
  extras.forEach((ex, i) => {
    const sx = dx1 + sg + i * (secW + sg)
    for (const row of rows) for (let col = 0; col < m; col++) {
      L.slots.push({ id: `c-${ex.key}-${r(row[0]!.y)}-${col}`, role: 'custom', key: ex.key, x: sx + col * (cell + g), y: row[0]!.y, w: cell, h: row[0]!.h, label: row[0]!.label, mask: row[0]!.mask, radius: row[0]!.radius })
    }
    const text = ex.name.toUpperCase()
    const base = head ? { y: head.y, h: head.h, size: head.fontSize, ls: head.letterSpacing } : { y: y0 - 6, h: 4.5, size: 3.6, ls: 0.6 }
    const size = Math.max(2.2, Math.min(base.size, secW / Math.max(1, text.length) / 0.8))
    const el = head
      ? { ...head, id: `${TPL_PREFIX}c-${ex.key}`, name: ex.name, text, x: sx, y: base.y, w: secW, h: base.h, fontSize: size, letterSpacing: base.ls * (size / base.size), align: 'left' as const }
      : heading(text, { x: sx, y: base.y, w: secW, h: base.h }, t, 'left', size)
    L.statics.push({ ...el, id: `${TPL_PREFIX}c-${ex.key}`, name: ex.name })
  })
}

/** Store a layout on the board. */
export const layoutRecord = (L: TemplateLayout): Layout => ({
  slots: L.slots.map((s, i) => ({ id: s.id ?? `s${i}`, role: s.role, key: s.key, x: s.x, y: s.y, w: s.w, h: s.h, mask: s.mask, label: s.label, radius: s.radius })),
  palette: L.palette
})

/** Fit an image element into a slot: materials/inspiration fill (cover), objects keep aspect (contain) and sit centred. */
export function fitIntoSlot(el: ImageElement, slot: Slot, aspect: number | null): ImageElement {
  const labelH = slot.label ? Math.min(7, slot.h * 0.22) : 0
  const bw = slot.w, bh = slot.h - labelH
  const fill = el.segment === 'materials' || el.segment === 'inspiration' || slot.mask === 'circle' || slot.mask === 'arch'
  let w = bw, h = bh
  if (slot.mask === 'circle') { w = h = Math.min(bw, bh) }
  else if (!fill && aspect) ({ w, h } = fitContain(aspect, 1, bw, bh))
  return {
    ...el, x: slot.x + (bw - w) / 2, y: slot.y + (bh - h), w, h, rotation: 0, crop: fill ? null : el.crop,
    mask: slot.mask ?? (fill ? 'rect' : 'none'), radius: slot.radius ?? 0,
    label: { ...el.label, visible: !!slot.label, fontSize: Math.min(2.8, Math.max(1.8, slot.w / 12)), width: slot.w + 1 }
  }
}

/** Lay a palette (1–8 colours) out in a template's palette area, reusing existing swatch ids and group. */
export function paletteSwatches(colors: { hex: string; name: string }[], area: NonNullable<TemplateLayout['palette']>, prev: SwatchElement[] = []): SwatchElement[] {
  const n = colors.length
  if (!n) return []
  const d = Math.min(area.d, (area.w - (n - 1) * 3) / n)
  const gap = n > 1 ? Math.min(12, (area.w - n * d) / (n - 1)) : 0
  const x0 = area.x + (area.w - (n * d + (n - 1) * gap)) / 2
  const gid = prev[0]?.groupId ?? nanoid(8)
  return colors.map((c, i) => makeSwatch(c.hex, { id: prev[i]?.id ?? nanoid(10), x: x0 + i * (d + gap), y: area.y, w: d, h: d, shape: area.shape, showHex: area.hex, showName: area.names !== false, colorName: c.name, groupId: gid }))
}

export interface ArrangeResult { scene: Scene; placed: number; unplaced: string[]; emptySlots: Slot[] }

/**
 * Apply a template: replace previous template statics, set background, (re)build palette swatches,
 * and auto-arrange image items into matching slots. Items that don't fit stay where they are.
 */
export function applyTemplate(scene: Scene, tpl: TemplateDef, theme: ThemeDef, aspectOf: (assetId: string) => number | null, opts: { paletteFromTheme?: boolean } = {}): ArrangeResult {
  const L = buildLayout(tpl, scene.orientation, theme, scene.title, scene.customSections)
  const keep = scene.elements.filter((e) => !isTemplateStatic(e))
  const images = keep.filter((e): e is ImageElement => e.kind === 'image' && e.segment !== 'logo' && !e.locked)
  const assigned = new Map<string, ImageElement>()
  const emptySlots: Slot[] = []
  const order = [...L.slots].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))
  for (const slot of order) {
    const el = images.find((i) => !assigned.has(i.id) && roleAccepts(slot.role, i, slot.key))
    if (el) { assigned.set(el.id, fitIntoSlot(el, slot, aspectOf(el.assetId))) } else emptySlots.push(slot)
  }
  // second pass: leftovers take any free slot of the same family (objects ↔ object slots, materials ↔ material slots)
  for (const el of images) {
    if (assigned.has(el.id)) continue
    const fam = family(el.segment)
    const i = fam ? emptySlots.findIndex((sl) => ROLE_FAMILY[sl.role] === fam) : -1
    if (i < 0) continue
    const [slot] = emptySlots.splice(i, 1)
    assigned.set(el.id, fitIntoSlot(el, slot!, aspectOf(el.assetId)))
  }
  // palette swatches
  let swatches = keep.filter((e): e is SwatchElement => e.kind === 'swatch')
  const others = keep.filter((e) => e.kind !== 'swatch')
  if (L.palette) {
    const colors = opts.paletteFromTheme || swatches.length === 0 ? theme.palette.map((p) => ({ hex: p.hex, name: p.name })) : swatches.map((s) => ({ hex: s.color, name: s.colorName }))
    swatches = paletteSwatches(colors, L.palette, swatches)
  }
  const statics = L.statics
  const elements: BoardElement[] = [
    ...statics.filter((e) => e.segment === 'background'),
    ...others.map((e) => assigned.get(e.id) ?? e),
    ...statics.filter((e) => e.segment !== 'background'),
    ...swatches
  ]
  const groups = [...scene.groups.filter((g) => elements.some((e) => e.groupId === g.id))]
  if (swatches[0]?.groupId && !groups.some((g) => g.id === swatches[0]!.groupId)) groups.push({ id: swatches[0]!.groupId!, name: 'Palette' })
  return {
    scene: { ...scene, background: L.background, templateId: tpl.id, elements, groups, layout: layoutRecord(L) },
    placed: assigned.size, unplaced: images.filter((i) => !assigned.has(i.id)).map((i) => i.id), emptySlots
  }
}

/** Library search hints for empty slots: which segment/category to pull suggestions from. */
const PRIORITY: Record<'furniture' | 'lighting' | 'decor', string[]> = {
  furniture: ['sofa', 'accent-chair', 'coffee-table', 'side-table', 'console', 'dining-table-and-chairs', 'tv-unit', 'sideboard', 'ottoman', 'bookshelf', 'bed', 'wardrobe', 'desk', 'vanity'],
  lighting: ['chandelier', 'pendant', 'floor-lamp', 'wall-sconce', 'table-lamp', 'track', 'downlight', 'cove-profile'],
  decor: ['vase', 'artwork', 'planter-indoor-plant', 'sculpture', 'cushions', 'rugs', 'mirror', 'pottery', 'books-trays', 'clock']
}
/** n-th suggestion for a role: object roles walk a priority list of categories so a board gets variety. */
const CLASSIC = new Set(['Art Deco', 'Luxury', 'Modern Classic', 'Neo-classical', 'Bohemian'])
/** Styles to try after the theme's own name (matches the bundled placeholder variants). */
export const styleFallbacks = (theme: string): string[] => (CLASSIC.has(theme) ? ['Art Deco', 'Luxury'] : ['Modern', 'Modern Natural'])
export function suggestionQuery(role: SlotRole, theme: ThemeDef, n = 0, key?: string): { segment: string; category?: string; subcategory?: string; style?: string } {
  const mat = theme.materials
  const obj = (seg: 'furniture' | 'lighting' | 'decor'): { segment: string; category: string; style: string } => ({ segment: seg, category: PRIORITY[seg][n % PRIORITY[seg].length]!, style: theme.name })
  switch (role) {
    case 'furniture': return obj('furniture')
    case 'lighting': return obj('lighting')
    case 'decor': return obj('decor')
    case 'key': return obj((['furniture', 'lighting', 'decor'] as const)[n % 3]!)
    case 'materials': { const m = mat[n % Math.max(1, mat.length)]; return m ? { segment: 'materials', category: m[1] } : { segment: 'materials' } }
    case 'hero': case 'inspiration': return { segment: 'inspiration' }
    case 'ceiling': return { segment: 'lighting', category: 'cove-profile' }
    case 'flooring': return { segment: 'materials', category: mat.find((m) => m[2] === 'floor')?.[1] ?? 'tiles', subcategory: 'floor' }
    case 'wall': return { segment: 'materials', category: mat.find((m) => m[1] === 'wall-panel' || m[1] === 'paint')?.[1] ?? 'wall-panel' }
    case 'fabric': return { segment: 'materials', category: 'fabrics' }
    case 'finish': return { segment: 'materials', category: mat.find((m) => ['cabinet-finish', 'handles', 'glass', 'marble'].includes(m[1]))?.[1] ?? 'marble' }
    case 'logo': return { segment: 'logo' }
    case 'custom': return { segment: 'custom', category: key }
  }
}
