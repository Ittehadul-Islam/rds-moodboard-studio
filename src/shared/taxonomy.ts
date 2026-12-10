import type { Segment } from './scene'
import { THEMES } from './types'

/**
 * Single source of truth for library categories. Used by pickers, Library Manager, folder auto-mapping,
 * placeholder generation, PSD folder names and PPTX group names.
 */
export interface Facet { key: string; label: string; values: string[] }
export interface Category { key: string; label: string; subs: { key: string; label: string }[]; facets: Facet[]; aliases?: string[] }
export interface LibrarySegment { segment: Segment; label: string; categories: Category[]; aliases?: string[] }

const sub = (...labels: string[]): { key: string; label: string }[] => labels.map((l) => ({ key: slug(l), label: l }))
export function slug(s: string): string { return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }

const STYLE: Facet = { key: 'style', label: 'Style', values: THEMES.filter((t) => t !== 'Custom') }
const HANDLE_COLORS = ['Black', 'Silver', 'Golden', 'Rose Gold', 'Champagne']
const NEUTRALS = ['White', 'Ivory', 'Beige', 'Greige', 'Grey', 'Charcoal', 'Black', 'Brown', 'Green', 'Blue', 'Burgundy', 'Gold', 'Pink', 'Terracotta']

const FURNITURE_ALIASES: Record<string, string[]> = ({
  bed: ['beds', 'headboard'], sofa: ['sofas', 'couch', 'sectional'], 'accent-chair': ['chair', 'chairs', 'armchair', 'lounge chair'],
  'dining-table-and-chairs': ['dining', 'dining table', 'dining set', 'dining chair'], 'side-table': ['end table', 'side tables'],
  'coffee-table': ['centre table', 'center table', 'coffee tables'], console: ['console table', 'consoles'], 'tv-unit': ['tv', 'media unit', 'tv console'],
  wardrobe: ['closet', 'wardrobes'], sideboard: ['buffet', 'credenza'], bookshelf: ['shelf', 'bookcase', 'shelving'], ottoman: ['pouf', 'bench'],
  desk: ['study table', 'writing desk'], vanity: ['dresser', 'dressing table']
})
const DECOR_ALIASES: Record<string, string[]> = ({
  vase: ['vases'], 'planter-indoor-plant': ['plant', 'plants', 'planter', 'indoor plant'], sculpture: ['sculptures', 'statue', 'bust'],
  artwork: ['art', 'painting', 'wall art', 'frame'], cushions: ['cushion', 'pillow', 'pillows'], rugs: ['rug', 'carpet'], 'books-trays': ['books', 'tray', 'trays'],
  pottery: ['ceramics', 'bowl'], mirror: ['mirrors'], clock: ['clocks']
})

export const LIBRARY: LibrarySegment[] = [
  {
    segment: 'materials', label: 'Materials', aliases: ['material', 'finishes', 'finish'],
    categories: [
      { key: 'tiles', label: 'Tiles', aliases: ['tile', 'ceramic', 'porcelain'], subs: sub('Floor', 'Wall', 'Toilet', 'Kitchen Backsplash'),
        facets: [{ key: 'size', label: 'Size', values: ['300×300', '300×600', '600×600', '600×1200', '800×800', '1200×2400', 'Mosaic'] },
          { key: 'finish', label: 'Finish', values: ['Matt', 'Glossy', 'Satin'] },
          { key: 'pattern', label: 'Pattern', values: ['Plain', 'Marble look', 'Wood look', 'Terrazzo', 'Geometric', 'Hexagon', 'Subway', 'Chevron'] }] },
      { key: 'marble', label: 'Marble', aliases: ['stone', 'granite', 'quartz'], subs: sub('Floor', 'Counter', 'Feature Wall'),
        facets: [{ key: 'type', label: 'Type', values: ['Carrara', 'Calacatta', 'Statuario', 'Emperador', 'Nero Marquina', 'Travertine', 'Onyx', 'Botticino', 'Verde Guatemala'] },
          { key: 'finish', label: 'Finish', values: ['Polished', 'Honed', 'Leathered'] }] },
      { key: 'wood', label: 'Wood', aliases: ['timber', 'veneers', 'laminates'], subs: sub('Oak', 'Walnut', 'Teak', 'Ash', 'Veneer', 'Laminate'),
        facets: [{ key: 'color', label: 'Colour', values: ['Light', 'Natural', 'Honey', 'Dark', 'Smoked', 'Whitewashed'] }] },
      { key: 'cabinet-finish', label: 'Cabinet Finish', aliases: ['cabinet', 'cabinetry', 'shutter'], subs: sub('Lacquer', 'Duco', 'HPL', 'Charcoal Sheet', 'Veneer', 'Acrylic'),
        facets: [{ key: 'color', label: 'Colour', values: NEUTRALS }] },
      { key: 'paint', label: 'Room Paint / Finish', aliases: ['paint', 'wall paint', 'room paint'], subs: sub('Luxury Emulsion', 'Breathe-easy', 'Plastic Paint', 'Texture', 'Limewash'),
        facets: [{ key: 'color', label: 'Colour', values: NEUTRALS }] },
      { key: 'glass', label: 'Glass', aliases: ['mirror'], subs: sub('Fluted', 'Reeded', 'Frosted', 'Back-painted', 'Mirror', 'Clear'),
        facets: [{ key: 'color', label: 'Colour', values: ['Clear', 'Bronze', 'Grey', 'Frosted', 'Tinted'] }] },
      { key: 'handles', label: 'Handles', aliases: ['handle', 'hardware', 'knobs'], subs: sub('Handle-less', 'Profile', 'Bar', 'Knob', 'Recessed'),
        facets: [{ key: 'color', label: 'Colour', values: HANDLE_COLORS }] },
      { key: 'wall-panel', label: 'Wall Panel', aliases: ['panel', 'panelling', 'paneling', 'wall treatment', 'cladding'], subs: sub('Fluted Panel', 'WPC', 'PU Board', 'Moulding', 'Fabric Panel', 'Stone Cladding'),
        facets: [{ key: 'color', label: 'Colour', values: NEUTRALS }] },
      { key: 'fabrics', label: 'Fabrics', aliases: ['fabric', 'textile', 'textiles', 'upholstery'], subs: sub('Velvet', 'Boucle', 'Linen', 'Leather', 'Jacquard'),
        facets: [{ key: 'place', label: 'Applies to', values: ['Sofa', 'Curtain', 'Bedding', 'Cushion', 'Upholstery'] }, { key: 'color', label: 'Colour', values: NEUTRALS }] }
    ]
  },
  {
    segment: 'furniture', label: 'Furniture', aliases: ['furnitures'],
    categories: ['Bed', 'Sofa', 'Accent Chair', 'Dining Table & Chairs', 'Side Table', 'Coffee Table', 'Console', 'TV Unit', 'Wardrobe', 'Sideboard', 'Bookshelf', 'Ottoman', 'Desk', 'Vanity']
      .map((l) => ({ key: slug(l), label: l, subs: [], facets: [STYLE], aliases: FURNITURE_ALIASES[slug(l)] ?? [] }))
  },
  {
    segment: 'lighting', label: 'Lighting', aliases: ['light', 'lights', 'lamps'],
    categories: ['Chandelier', 'Pendant', 'Wall Sconce', 'Floor Lamp', 'Table Lamp', 'Cove / Profile', 'Downlight', 'Track']
      .map((l) => ({ key: slug(l), label: l, subs: [], facets: [{ key: 'colorTemp', label: 'Colour temp', values: ['2700K', '3000K', '4000K', '6000K'] }, STYLE] }))
  },
  {
    segment: 'decor', label: 'Decor', aliases: ['decoration', 'accessories', 'decor elements'],
    categories: ['Vase', 'Pottery', 'Planter / Indoor Plant', 'Sculpture', 'Mirror', 'Clock', 'Artwork', 'Cushions', 'Rugs', 'Books / Trays']
      .map((l) => ({ key: slug(l), label: l, subs: [], facets: [STYLE], aliases: DECOR_ALIASES[slug(l)] ?? [] }))
  },
  {
    segment: 'inspiration', label: 'Inspiration', aliases: ['hero', 'inspiration images', 'references', 'renders'],
    categories: [{ key: 'hero', label: 'Hero / Render', subs: [], facets: [STYLE] }, { key: 'detail', label: 'Detail', subs: [], facets: [STYLE] }, { key: 'ceiling', label: 'Ceiling', subs: [], facets: [STYLE] }]
  },
  { segment: 'logo', label: 'Logos', aliases: ['logo', 'branding', 'brand'], categories: [{ key: 'logo', label: 'Logo', subs: [], facets: [] }] },
  // user-defined segments (e.g. "Sanitary Ware"): one category each, filled at runtime from the database
  { segment: 'custom', label: 'Custom', aliases: ['custom segments', 'custom segment', 'other'], categories: [] }
]

/** Register the office's custom segments (key + name) so pickers, folder mapping and exports know them. */
export function setCustomSegments(list: { key: string; name: string }[]): void {
  const seg = LIBRARY.find((s) => s.segment === 'custom')!
  seg.categories = list.map((c) => ({ key: c.key, label: c.name, subs: [], facets: [STYLE] }))
}
export const customSegments = (): Category[] => LIBRARY.find((s) => s.segment === 'custom')!.categories

export function findSegment(segment: Segment): LibrarySegment | undefined { return LIBRARY.find((s) => s.segment === segment) }
export function findCategory(segment: Segment, category: string): Category | undefined { return findSegment(segment)?.categories.find((c) => c.key === category) }
export function categoryLabel(segment: Segment, category: string, subcategory = ''): string {
  const c = findCategory(segment, category)
  const s = c?.subs.find((x) => x.key === subcategory)
  return [c?.label ?? category, s?.label].filter(Boolean).join(' · ')
}
/** PSD folder path / PPTX group name for an element, e.g. "Materials/Tiles". */
export function exportFolder(segment: Segment, category: string): string[] {
  const seg = findSegment(segment)
  if (!seg) return []
  const c = seg.categories.find((x) => x.key === category)
  if (segment === 'custom') return [c?.label ?? (category || seg.label)] // each custom segment is its own folder
  return segment === 'materials' && c ? [seg.label, c.label] : [seg.label]
}
