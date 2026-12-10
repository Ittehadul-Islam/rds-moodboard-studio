import type { Segment } from './scene'
import { LIBRARY, slug, type Category, type LibrarySegment } from './taxonomy'

export const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.svg'] as const
export const isImageFile = (name: string): boolean => IMAGE_EXTS.some((e) => name.toLowerCase().endsWith(e))

export interface Mapping {
  segment: Segment
  category: string
  subcategory: string
  style: string
  attrs: Record<string, string>
  /** 0 = nothing recognised (fallback), 1 = segment only, 2 = +category, 3 = +sub/style/facet */
  confidence: 0 | 1 | 2 | 3
  unmatched: string[]
}

const norm = (s: string): string => slug(s.replace(/[_]+/g, ' '))
const singular = (s: string): string => s.replace(/ies$/, 'y').replace(/(?<!s)s$/, '')
const same = (a: string, b: string): boolean => { const x = norm(a), y = norm(b); return x === y || singular(x) === singular(y) }

function segMatch(dir: string): LibrarySegment | undefined {
  // a "Custom" folder only means the custom segments once the office has some
  return LIBRARY.find((s) => (s.segment !== 'custom' || s.categories.length > 0) && (same(dir, s.label) || same(dir, s.segment) || (s.aliases ?? []).some((a) => same(dir, a))))
}
function catMatch(dir: string, within?: LibrarySegment): { seg: LibrarySegment; cat: Category } | undefined {
  for (const seg of within ? [within] : LIBRARY) {
    const cat = seg.categories.find((c) => same(dir, c.label) || same(dir, c.key) || (c.aliases ?? []).some((a) => same(dir, a)))
    if (cat) return { seg, cat }
  }
  return undefined
}

/**
 * Map a path relative to the import root (folders + file) to a library location.
 * e.g. "Furniture/Sofa/Modern/x.png" → furniture/sofa, style Modern;  "Materials/Marble/Floor/Carrara/y.jpg" → materials/marble/floor, type Carrara.
 */
export function mapPath(relPath: string, fallback: Segment = 'inspiration'): Mapping {
  const parts = relPath.split(/[\\/]+/).filter(Boolean)
  const dirs = parts.slice(0, -1)
  const m: Mapping = { segment: fallback, category: fallback === 'inspiration' ? 'hero' : '', subcategory: '', style: '', attrs: {}, confidence: 0, unmatched: [] }
  let seg: LibrarySegment | undefined
  let cat: Category | undefined
  for (const d of dirs) {
    if (!seg) {
      const s = segMatch(d)
      if (s) { seg = s; m.segment = s.segment; m.category = s.categories.length === 1 ? s.categories[0]!.key : ''; m.confidence = 1; continue }
    }
    if (!cat) {
      const c = catMatch(d, seg)
      if (c) { seg = c.seg; cat = c.cat; m.segment = c.seg.segment; m.category = c.cat.key; m.confidence = 2; continue }
    }
    if (cat) {
      const s = cat.subs.find((x) => same(d, x.label) || same(d, x.key))
      if (s && !m.subcategory) { m.subcategory = s.key; m.confidence = 3; continue }
      let hit = false
      for (const f of cat.facets) {
        const v = f.values.find((x) => same(d, x))
        if (v) { if (f.key === 'style') m.style = v; else m.attrs[f.key] = v; m.confidence = 3; hit = true; break }
      }
      if (hit) continue
    }
    m.unmatched.push(d)
  }
  if (seg && !m.category && seg.categories[0]) m.category = seg.categories[0].key
  return m
}

/** Human-friendly item name from a file name: "calacatta_gold-polished.JPG" → "Calacatta Gold Polished". */
export function nameFromFile(file: string): string {
  const base = file.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, '')
  const cleaned = base.replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim()
  return (cleaned || 'Untitled').replace(/\b\p{Ll}/gu, (c) => c.toUpperCase()).slice(0, 120)
}
