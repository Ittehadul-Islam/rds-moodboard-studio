import type { Segment } from '../scene'
import { cabinet, fabric, glass, handle, marble, paint, terrazzo, tiles, wallPanel, wood } from './materials'
import { DECOR, FURNITURE, LIGHTING, lightDefs, objectSvg, type Colors } from './objects'
import { shade, svg } from './rng'
import { TEMP_COLOR } from '../lighting'

export interface PlaceholderDef {
  key: string // stable id: same key → same asset across PCs/versions
  segment: Segment
  category: string
  subcategory: string
  style: string
  name: string
  attrs: Record<string, string>
  render: () => string
}

const MARBLES: Record<string, [string, string]> = {
  Carrara: ['#eeeeec', '#8d9399'], Calacatta: ['#f6f2ea', '#8a7a5e'], Statuario: ['#f7f7f5', '#5d6166'], Emperador: ['#6b4a35', '#e0c9a6'],
  'Nero Marquina': ['#1d1d1f', '#f0f0f0'], Travertine: ['#d9c7a8', '#b59a72'], Onyx: ['#e9d9b8', '#b98d55'], Botticino: ['#e8dcc6', '#b7a585'], 'Verde Guatemala': ['#1f4a3c', '#d8e6dd']
}
const WOODS: Record<string, string> = { Oak: '#c79c6a', Walnut: '#6e4a33', Teak: '#a8703e', Ash: '#d9c3a1', Veneer: '#b2845a', Laminate: '#cfb08b' }

export function buildPlaceholderCatalog(): PlaceholderDef[] {
  const out: PlaceholderDef[] = []
  const add = (d: Omit<PlaceholderDef, 'key'>): void => { out.push({ ...d, key: `ph:${d.segment}:${d.category}:${d.subcategory}:${d.name}` }) }
  const M = (category: string, subcategory: string, name: string, render: () => string, attrs: Record<string, string> = {}): void =>
    add({ segment: 'materials', category, subcategory, style: '', name, attrs, render })

  // Tiles: 4 places × 2 looks
  const tileSets: [string, string, string, string, string][] = [
    ['floor', 'Ivory Matt Floor Tile', '#e9e2d6', 'Plain', 'Matt'], ['floor', 'Terrazzo Floor Tile', '#ece6dc', 'Terrazzo', 'Satin'],
    ['wall', 'Sage Subway Wall Tile', '#a8b5a0', 'Subway', 'Glossy'], ['wall', 'Hexagon Wall Tile', '#d9d2c7', 'Hexagon', 'Matt'],
    ['toilet', 'Grey Mosaic Toilet Tile', '#9aa0a3', 'Mosaic', 'Glossy'], ['toilet', 'Marble-look Toilet Tile', '#eeeeec', 'Marble look', 'Glossy'],
    ['kitchen-backsplash', 'Chevron Backsplash', '#f1ece4', 'Chevron', 'Glossy'], ['kitchen-backsplash', 'Geometric Backsplash', '#2f4a5c', 'Geometric', 'Matt']
  ]
  for (const [sub, name, col, pattern, finish] of tileSets) {
    M('tiles', sub, name, () => pattern === 'Terrazzo' ? terrazzo(col, ['#8b8178', '#c8b79e', '#5b5550', '#e3d3bd'], name) : pattern === 'Marble look' ? marble(col, '#8d9399', name, 0.7) : tiles(col, shade(col, -0.2), pattern, name),
      { pattern, finish, size: pattern === 'Mosaic' ? 'Mosaic' : pattern === 'Subway' ? '300×600' : '600×600' })
  }
  // Marble: 3 places × 3 types
  const marblePlaces: [string, string[]][] = [['floor', ['Carrara', 'Emperador', 'Botticino']], ['counter', ['Calacatta', 'Nero Marquina', 'Statuario']], ['feature-wall', ['Onyx', 'Verde Guatemala', 'Travertine']]]
  for (const [sub, types] of marblePlaces) for (const t of types) { const [b, v] = MARBLES[t]!; M('marble', sub, `${t} Marble`, () => marble(b, v, `${t}${sub}`), { type: t, finish: 'Polished' }) }
  for (const [t, c] of Object.entries(WOODS)) M('wood', t.toLowerCase(), `${t} ${t === 'Laminate' || t === 'Veneer' ? '' : 'Wood'}`.trim(), () => wood(c, t, t === 'Laminate'), { color: 'Natural' })
  const cab: [string, string, string][] = [['lacquer', 'Lacquer', '#f1ede6'], ['duco', 'Duco', '#2e4a43'], ['hpl', 'HPL', '#cfc6b8'], ['charcoal-sheet', 'Charcoal Sheet', '#2b2a2a'], ['veneer', 'Veneer', '#8d6142'], ['acrylic', 'Acrylic', '#7a1f2b']]
  for (const [sub, label, c] of cab) M('cabinet-finish', sub, `${label} Shutter`, () => cabinet(label, c, label), { color: label === 'Acrylic' ? 'Burgundy' : '' })
  const paints: [string, string, string, string][] = [['luxury-emulsion', 'Luxury Emulsion', '#efe7da', 'Ivory'], ['breathe-easy', 'Breathe-easy', '#d9d4cb', 'Greige'], ['plastic-paint', 'Plastic Paint', '#e8dfd3', 'Beige'], ['texture', 'Texture', '#c9b79e', 'Beige'], ['limewash', 'Limewash', '#b9a38a', 'Terracotta']]
  for (const [sub, label, c, colorName] of paints) M('paint', sub, `${label} — ${colorName}`, () => paint(c, label, label), { color: colorName })
  const glasses: [string, string, string, string][] = [['fluted', 'Fluted', '#c6d2d4', 'Clear'], ['reeded', 'Reeded', '#b08d63', 'Bronze'], ['frosted', 'Frosted', '#dfe5e6', 'Frosted'], ['back-painted', 'Back-painted', '#22343b', 'Tinted'], ['mirror', 'Mirror', '#c9ced3', 'Clear'], ['clear', 'Clear', '#8c9799', 'Grey']]
  for (const [sub, label, c, colorName] of glasses) M('glass', sub, colorName === label ? `${label} Glass` : `${colorName} ${label} Glass`, () => glass(c, label), { color: colorName })
  const hs: [string, string, string][] = [['handle-less', 'Handle-less', 'Black'], ['profile', 'Profile', 'Champagne'], ['bar', 'Bar', 'Golden'], ['knob', 'Knob', 'Rose Gold'], ['recessed', 'Recessed', 'Silver']]
  for (const [sub, label, color] of hs) M('handles', sub, `${color} ${label} Handle`, () => handle(label, color), { color })
  const wp: [string, string, string][] = [['fluted-panel', 'Fluted Panel', '#b48a60'], ['wpc', 'WPC', '#8a6a4a'], ['pu-board', 'PU Board', '#cdbfa9'], ['moulding', 'Moulding', '#ece6dc'], ['fabric-panel', 'Fabric Panel', '#7d6a5a'], ['stone-cladding', 'Stone Cladding', '#a89b8a']]
  for (const [sub, label, c] of wp) M('wall-panel', sub, label, () => wallPanel(label, c, label))
  const fb: [string, string, string, string][] = [['velvet', 'Velvet', '#1f4d3a', 'Sofa'], ['boucle', 'Boucle', '#ece4d6', 'Upholstery'], ['linen', 'Linen', '#cbbba3', 'Curtain'], ['leather', 'Leather', '#7b4a2c', 'Upholstery'], ['jacquard', 'Jacquard', '#6a1e2d', 'Cushion']]
  for (const [sub, label, c, place] of fb) M('fabrics', sub, `${label} Fabric`, () => fabric(c, label, label), { place })

  // Furniture: 14 types × 2 styles
  const fStyles: [string, Colors][] = [['Modern', { c: '#d9d0c3', m: '#b08d57', w: '#8a6a4a' }], ['Art Deco', { c: '#1f4d3a', m: '#c9a35b', w: '#2b2522' }]]
  for (const [type, draw] of Object.entries(FURNITURE)) for (const [style, k] of fStyles) {
    const label = type.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ').replace('And', '&').replace('Tv', 'TV')
    add({ segment: 'furniture', category: type, subcategory: '', style, name: `${style} ${label}`, attrs: {}, render: () => objectSvg(draw(k), k) })
  }
  // Lighting: 8 types × 2 temperatures
  const lStyles: [string, string, Colors][] = [['Modern', '3000K', { c: '#e9e2d6', m: '#b08d57', w: '#8a6a4a' }], ['Luxury', '2700K', { c: '#2b2522', m: '#d4b06a', w: '#2b2522' }]]
  for (const [type, draw] of Object.entries(LIGHTING)) for (const [style, temp, k] of lStyles) {
    const label = type === 'cove-profile' ? 'Cove Light' : type.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ')
    add({ segment: 'lighting', category: type, subcategory: '', style, name: `${style} ${label}`, attrs: { colorTemp: temp }, render: () => objectSvg(draw(k), k, lightDefs(TEMP_COLOR[temp as '3000K'])) })
  }
  // Decor: 10 types × 2 palettes
  const dStyles: [string, Colors][] = [['Modern Natural', { c: '#c7a98a', m: '#b08d57', w: '#a07a55' }], ['Luxury', { c: '#6a1e2d', m: '#c9a35b', w: '#3a2a24' }]]
  for (const [type, draw] of Object.entries(DECOR)) for (const [style, k] of dStyles) {
    const label = type === 'planter-indoor-plant' ? 'Indoor Plant' : type === 'books-trays' ? 'Books & Tray' : type.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ')
    add({ segment: 'decor', category: type, subcategory: '', style, name: `${style} ${label}`, attrs: {}, render: () => objectSvg(draw(k), k) })
  }
  // Inspiration: simple room vignettes
  const rooms: [string, string, string, string][] = [['Warm Living Vignette', '#efe6d8', '#c7a98a', '#1f2f45'], ['Art Deco Lounge Vignette', '#1f4d3a', '#c9a35b', '#6a1e2d'], ['Japandi Bedroom Vignette', '#e9e4da', '#a58b6f', '#3d3a36'], ['Classic Dining Vignette', '#f2eee8', '#b9a07a', '#6a1e2d']]
  rooms.forEach(([name, wall, acc, sofa], i) => add({ segment: 'inspiration', category: i === 3 ? 'detail' : 'hero', subcategory: '', style: '', name, attrs: {}, render: () => roomVignette(wall, acc, sofa) }))
  add({ segment: 'logo', category: 'logo', subcategory: '', style: '', name: 'RDS Logo (sample)', attrs: {}, render: () => sampleLogo() })
  return out
}

function roomVignette(wall: string, acc: string, sofa: string): string {
  const defs = `<linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(acc, -0.1)}"/><stop offset="1" stop-color="${shade(acc, -0.45)}"/></linearGradient>
<radialGradient id="lt" cx="50%" cy="20%" r="60%"><stop offset="0" stop-color="#fff5dc" stop-opacity=".8"/><stop offset="1" stop-color="#fff5dc" stop-opacity="0"/></radialGradient>`
  return svg(`<rect width="1200" height="800" fill="${wall}"/><rect y="560" width="1200" height="240" fill="url(#fl)"/>
<path d="M480 560 V250 A120 120 0 0 1 720 250 V560Z" fill="${shade(wall, -0.12)}" stroke="${acc}" stroke-width="6"/>
${[160, 1040].map((x) => `<rect x="${x - 6}" y="180" width="12" height="380" fill="${acc}" opacity=".7"/>`).join('')}
<rect x="330" y="430" width="540" height="110" rx="40" fill="${sofa}"/><rect x="300" y="470" width="600" height="110" rx="30" fill="${shade(sofa, 0.12)}"/>
<ellipse cx="600" cy="650" rx="200" ry="26" fill="${shade(acc, 0.2)}"/><rect x="590" y="650" width="20" height="60" fill="${acc}"/>
<circle cx="600" cy="120" r="50" fill="${acc}" opacity=".85"/><rect width="1200" height="800" fill="url(#lt)"/>`, 1200, 800, defs)
}
function sampleLogo(): string {
  return svg(`<g fill="none" stroke="#a8834f" stroke-width="10"><path d="M80 320V160a120 120 0 0 1 240 0v160M140 320V170a60 60 0 0 1 120 0v150M200 40v40"/></g>
<text x="360" y="220" font-family="Cormorant Garamond, serif" font-size="150" font-weight="600" fill="#26221e">RDS</text>
<text x="368" y="290" font-family="Montserrat, sans-serif" font-size="40" letter-spacing="14" fill="#8f8478">INTERIORS</text>`, 800, 400)
}
