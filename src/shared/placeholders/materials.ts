import { hashSeed, r2, rng, shade, svg } from './rng'

/** Shared noise filter: subtle surface grain. */
const grain = (id: string, freq: number, opacity: number, seed: number): string =>
  `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${seed % 1000}"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope="${opacity}"/></feComponentTransfer></filter>`

export function marble(base: string, vein: string, seed: string, density = 1): string {
  const r = rng(hashSeed(seed))
  const veins: string[] = []
  const n = Math.round((6 + r() * 6) * density)
  for (let i = 0; i < n; i++) {
    let x = r() * 800, y = -40
    const dx = (r() - 0.3) * 260
    let d = `M${r2(x)} ${r2(y)}`
    const steps = 5 + Math.floor(r() * 4)
    for (let s = 0; s < steps; s++) {
      const nx = x + dx / steps + (r() - 0.5) * 160, ny = y + 880 / steps
      d += ` C${r2(x + (r() - 0.5) * 120)} ${r2(y + 60)} ${r2(nx + (r() - 0.5) * 120)} ${r2(ny - 60)} ${r2(nx)} ${r2(ny)}`
      x = nx; y = ny
    }
    const w = 0.6 + r() * (i < 2 ? 7 : 2.5)
    veins.push(`<path d="${d}" fill="none" stroke="${vein}" stroke-width="${r2(w)}" stroke-opacity="${r2(0.35 + r() * 0.5)}" filter="url(#vb)"/>`)
  }
  const defs = `${grain('g', 0.012, 0.18, hashSeed(seed))}<filter id="vb"><feGaussianBlur stdDeviation="0.9"/></filter>
<radialGradient id="cl" cx="30%" cy="30%" r="80%"><stop offset="0" stop-color="${shade(base, 0.12)}"/><stop offset="1" stop-color="${shade(base, -0.06)}"/></radialGradient>`
  return svg(`<rect width="800" height="800" fill="url(#cl)"/><rect width="800" height="800" filter="url(#g)"/>${veins.join('')}`, 800, 800, defs)
}

export function wood(base: string, seed: string, plank = false): string {
  const r = rng(hashSeed(seed))
  const lines: string[] = []
  for (let y = 0; y < 820; y += 3 + r() * 6) {
    let d = `M-10 ${r2(y)}`
    for (let x = 0; x <= 820; x += 80) d += ` Q${r2(x + 40)} ${r2(y + (r() - 0.5) * 8)} ${r2(x + 80)} ${r2(y + (r() - 0.5) * 4)}`
    lines.push(`<path d="${d}" fill="none" stroke="${shade(base, r() > 0.5 ? -0.25 : 0.12)}" stroke-width="${r2(0.6 + r() * 1.8)}" stroke-opacity="${r2(0.25 + r() * 0.4)}"/>`)
  }
  const knots = Array.from({ length: 2 }, () => { const cx = r() * 800, cy = r() * 800; return `<ellipse cx="${r2(cx)}" cy="${r2(cy)}" rx="${r2(18 + r() * 20)}" ry="${r2(5 + r() * 5)}" fill="none" stroke="${shade(base, -0.35)}" stroke-width="2" opacity=".35"/>` })
  const planks = plank ? Array.from({ length: 4 }, (_, i) => {
    const jx = r2(r() * 800)
    return `<line x1="0" x2="800" y1="${200 * (i + 1)}" y2="${200 * (i + 1)}" stroke="${shade(base, -0.45)}" stroke-width="2.5" opacity=".6"/><line x1="${jx}" x2="${jx}" y1="${200 * i}" y2="${200 * i + 200}" stroke="${shade(base, -0.45)}" stroke-width="2" opacity=".5"/>`
  }).join('') : ''
  const defs = `<filter id="wg" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.09" numOctaves="3" seed="${hashSeed(seed) % 999}"/><feColorMatrix type="matrix" values="0 0 0 0 ${parseInt(base.slice(1, 3), 16) / 400} 0 0 0 0 ${parseInt(base.slice(3, 5), 16) / 450} 0 0 0 0 ${parseInt(base.slice(5, 7), 16) / 500} 0 0 0 .55 0"/></filter>`
  return svg(`<rect width="800" height="800" fill="${base}"/><rect width="800" height="800" filter="url(#wg)"/>${lines.join('')}${knots.join('')}${planks}`, 800, 800, defs)
}

export function terrazzo(base: string, chips: string[], seed: string): string {
  const r = rng(hashSeed(seed))
  const parts: string[] = []
  for (let i = 0; i < 260; i++) {
    const cx = r() * 800, cy = r() * 800, s = 4 + r() * (i < 30 ? 26 : 12), n = 4 + Math.floor(r() * 3)
    const pts = Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2 + r() * 0.8; const rr = s * (0.5 + r() * 0.6); return `${r2(cx + Math.cos(a) * rr)},${r2(cy + Math.sin(a) * rr)}` }).join(' ')
    parts.push(`<polygon points="${pts}" fill="${chips[Math.floor(r() * chips.length)]}"/>`)
  }
  return svg(`<rect width="800" height="800" fill="${base}"/>${parts.join('')}<rect width="800" height="800" filter="url(#g)"/>`, 800, 800, grain('g', 0.6, 0.12, hashSeed(seed)))
}

export function fluted(base: string, rib = 32, glass = false): string {
  const defs = `<linearGradient id="rib" x1="0" x2="1"><stop offset="0" stop-color="${shade(base, -0.28)}"/><stop offset=".35" stop-color="${shade(base, 0.18)}"/><stop offset=".7" stop-color="${base}"/><stop offset="1" stop-color="${shade(base, -0.32)}"/></linearGradient>
<pattern id="p" width="${rib}" height="800" patternUnits="userSpaceOnUse"><rect width="${rib}" height="800" fill="url(#rib)"/></pattern>`
  const sheen = glass ? '<rect width="800" height="800" fill="url(#gl)" opacity=".35"/>' : ''
  return svg(`<rect width="800" height="800" fill="url(#p)"/>${sheen}`, 800, 800, defs + (glass ? '<linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient>' : ''))
}

export function tiles(base: string, grout: string, pattern: string, seed: string): string {
  const r = rng(hashSeed(seed))
  const t: string[] = []
  if (pattern === 'Hexagon') {
    const s = 60, h = Math.sqrt(3) * s
    for (let row = -1; row < 800 / h + 2; row++) for (let col = -1; col < 800 / (s * 1.5) + 2; col++) {
      const cx = col * s * 1.5, cy = row * h + (col % 2 ? h / 2 : 0)
      const pts = Array.from({ length: 6 }, (_, k) => `${r2(cx + Math.cos((k * Math.PI) / 3) * (s - 3))},${r2(cy + Math.sin((k * Math.PI) / 3) * (s - 3))}`).join(' ')
      t.push(`<polygon points="${pts}" fill="${shade(base, (r() - 0.5) * 0.08)}"/>`)
    }
  } else if (pattern === 'Subway') {
    for (let y = 0; y < 800; y += 50) for (let x = (y / 50) % 2 ? -50 : 0; x < 800; x += 100) t.push(`<rect x="${x + 2}" y="${y + 2}" width="96" height="46" rx="3" fill="${shade(base, (r() - 0.5) * 0.1)}"/>`)
  } else if (pattern === 'Chevron') {
    for (let y = -100; y < 900; y += 80) for (let x = 0; x < 800; x += 160) {
      t.push(`<polygon points="${x},${y} ${x + 80},${y + 60} ${x + 80},${y + 136} ${x},${y + 76}" fill="${shade(base, (r() - 0.5) * 0.14)}" stroke="${grout}" stroke-width="3"/>`)
      t.push(`<polygon points="${x + 80},${y + 60} ${x + 160},${y} ${x + 160},${y + 76} ${x + 80},${y + 136}" fill="${shade(base, (r() - 0.5) * 0.14 - 0.08)}" stroke="${grout}" stroke-width="3"/>`)
    }
  } else if (pattern === 'Geometric') {
    for (let y = 0; y < 800; y += 100) for (let x = 0; x < 800; x += 100) {
      t.push(`<rect x="${x + 2}" y="${y + 2}" width="96" height="96" fill="${base}"/><path d="M${x + 2} ${y + 50}L${x + 50} ${y + 2}L${x + 98} ${y + 50}L${x + 50} ${y + 98}Z" fill="${shade(base, -0.25)}"/><circle cx="${x + 50}" cy="${y + 50}" r="14" fill="${shade(base, 0.25)}"/>`)
    }
  } else {
    const n = pattern === 'Mosaic' ? 20 : 4
    const sz = 800 / n
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) t.push(`<rect x="${r2(x * sz + 2)}" y="${r2(y * sz + 2)}" width="${r2(sz - 4)}" height="${r2(sz - 4)}" fill="${shade(base, (r() - 0.5) * (pattern === 'Mosaic' ? 0.25 : 0.06))}"/>`)
  }
  return svg(`<rect width="800" height="800" fill="${grout}"/>${t.join('')}<rect width="800" height="800" filter="url(#g)"/>`, 800, 800, grain('g', 0.9, 0.08, hashSeed(seed)))
}

export function paint(color: string, kind: string, seed: string): string {
  const s = hashSeed(seed) % 999
  const filters: Record<string, string> = {
    'Luxury Emulsion': grain('g', 0.8, 0.05, s), 'Breathe-easy': grain('g', 0.8, 0.07, s), 'Plastic Paint': grain('g', 1.2, 0.06, s),
    Texture: `<filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="4" seed="${s}"/><feDiffuseLighting lighting-color="#fff" surfaceScale="3"><feDistantLight azimuth="45" elevation="55"/></feDiffuseLighting><feComponentTransfer><feFuncA type="linear" slope=".35"/></feComponentTransfer><feBlend in2="SourceGraphic" mode="multiply"/></filter>`,
    Limewash: `<filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.006" numOctaves="4" seed="${s}"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".42"/></feComponentTransfer></filter>`
  }
  return svg(`<rect width="800" height="800" fill="${color}"/><rect width="800" height="800" fill="${color}" filter="url(#g)"/>`, 800, 800, filters[kind] ?? filters['Luxury Emulsion']!)
}

export function fabric(color: string, texture: string, seed: string): string {
  const r = rng(hashSeed(seed)), s = hashSeed(seed) % 999
  if (texture === 'Velvet') return svg(`<rect width="800" height="800" fill="url(#v)"/><rect width="800" height="800" filter="url(#g)"/>`, 800, 800,
    `<radialGradient id="v" cx="35%" cy="30%" r="90%"><stop offset="0" stop-color="${shade(color, 0.28)}"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, -0.45)}"/></radialGradient>${grain('g', 0.9, 0.1, s)}`)
  if (texture === 'Boucle') {
    const loops = Array.from({ length: 1400 }, () => `<circle cx="${r2(r() * 800)}" cy="${r2(r() * 800)}" r="${r2(3 + r() * 6)}" fill="none" stroke="${shade(color, (r() - 0.5) * 0.3)}" stroke-width="${r2(1.5 + r() * 2)}"/>`)
    return svg(`<rect width="800" height="800" fill="${shade(color, -0.08)}"/>${loops.join('')}`)
  }
  if (texture === 'Leather') return svg(`<rect width="800" height="800" fill="${color}"/><rect width="800" height="800" fill="${color}" filter="url(#l)"/><rect width="800" height="800" fill="url(#sh)"/>`, 800, 800,
    `<filter id="l"><feTurbulence type="turbulence" baseFrequency="0.08" numOctaves="2" seed="${s}"/><feDiffuseLighting lighting-color="#fff" surfaceScale="1.6"><feDistantLight azimuth="60" elevation="50"/></feDiffuseLighting><feBlend in2="SourceGraphic" mode="multiply"/></filter><linearGradient id="sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>`)
  if (texture === 'Jacquard') {
    const motif = `<g fill="none" stroke="${shade(color, 0.3)}" stroke-width="3"><path d="M100 20 C140 60 140 100 100 140 C60 100 60 60 100 20Z"/><path d="M100 140 C130 160 160 160 180 140 M100 140 C70 160 40 160 20 140"/><circle cx="100" cy="80" r="10"/></g>`
    return svg(`<rect width="800" height="800" fill="${color}"/><rect width="800" height="800" fill="url(#m)"/><rect width="800" height="800" filter="url(#g)"/>`, 800, 800,
      `<pattern id="m" width="200" height="180" patternUnits="userSpaceOnUse">${motif}</pattern>${grain('g', 1.1, 0.12, s)}`)
  }
  // Linen (default): fine cross-weave
  const lines: string[] = []
  for (let i = 0; i < 800; i += 4) {
    lines.push(`<line x1="0" y1="${i}" x2="800" y2="${i + (r() - 0.5) * 2}" stroke="${shade(color, (r() - 0.5) * 0.25)}" stroke-width="${r2(1 + r() * 1.5)}" opacity=".7"/>`)
    lines.push(`<line y1="0" x1="${i}" y2="800" x2="${i + (r() - 0.5) * 2}" stroke="${shade(color, (r() - 0.5) * 0.25)}" stroke-width="${r2(1 + r() * 1.2)}" opacity=".5"/>`)
  }
  return svg(`<rect width="800" height="800" fill="${color}"/>${lines.join('')}`)
}

export function glass(tint: string, kind: string): string {
  if (kind === 'Fluted' || kind === 'Reeded') return fluted(tint, kind === 'Reeded' ? 14 : 34, true)
  const defs = `<linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".4" stop-color="#fff" stop-opacity=".05"/><stop offset=".6" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
${grain('g', 1.4, 0.3, 7)}`
  const base = kind === 'Mirror' ? '#c9ced3' : kind === 'Back-painted' ? tint : shade(tint, 0.35)
  const frost = kind === 'Frosted' ? '<rect width="800" height="800" fill="#fff" opacity=".35"/><rect width="800" height="800" filter="url(#g)"/>' : ''
  const streaks = kind === 'Mirror' || kind === 'Clear' ? '<path d="M120 0 L260 0 L60 800 L-80 800Z M330 0 L380 0 L180 800 L130 800Z" fill="#fff" opacity=".35"/>' : ''
  return svg(`<rect width="800" height="800" fill="${base}"/>${frost}<rect width="800" height="800" fill="url(#r)"/>${streaks}`, 800, 800, defs)
}

export const METAL: Record<string, [string, string]> = { Black: ['#1d1d1f', '#4a4a4f'], Silver: ['#a9adb3', '#eef0f2'], Golden: ['#a67c2e', '#f1d58a'], 'Rose Gold': ['#b0705e', '#f3c2b0'], Champagne: ['#b79f7a', '#efe3c9'] }

export function handle(style: string, color: string, door = '#e9e3da'): string {
  const [dark, light] = METAL[color] ?? METAL.Silver!
  const defs = `<linearGradient id="m" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dark}"/><stop offset=".45" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
<linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(door, 0.05)}"/><stop offset="1" stop-color="${shade(door, -0.08)}"/></linearGradient>
<filter id="s"><feDropShadow dx="6" dy="8" stdDeviation="6" flood-opacity=".3"/></filter>`
  const panel = `<rect width="800" height="800" fill="url(#d)"/><line x1="400" y1="0" x2="400" y2="800" stroke="${shade(door, -0.25)}" stroke-width="5"/>`
  const parts: Record<string, string> = {
    'Handle-less': `<rect x="0" y="90" width="800" height="34" fill="${shade(door, -0.45)}"/><rect x="0" y="124" width="800" height="8" fill="url(#m)"/>`,
    Profile: `<rect x="378" y="0" width="16" height="800" fill="url(#m)" filter="url(#s)"/><rect x="406" y="0" width="16" height="800" fill="url(#m)" filter="url(#s)"/>`,
    Bar: `<g filter="url(#s)"><rect x="340" y="200" width="26" height="400" rx="13" fill="url(#m)"/><rect x="434" y="200" width="26" height="400" rx="13" fill="url(#m)"/></g>`,
    Knob: `<g filter="url(#s)"><circle cx="350" cy="400" r="34" fill="url(#m)"/><circle cx="450" cy="400" r="34" fill="url(#m)"/></g>`,
    Recessed: `<rect x="330" y="300" width="50" height="200" rx="25" fill="${shade(door, -0.35)}"/><rect x="420" y="300" width="50" height="200" rx="25" fill="${shade(door, -0.35)}"/><rect x="336" y="306" width="38" height="188" rx="19" fill="url(#m)" opacity=".85"/><rect x="426" y="306" width="38" height="188" rx="19" fill="url(#m)" opacity=".85"/>`
  }
  return svg(panel + (parts[style] ?? parts.Bar!), 800, 800, defs)
}

export function cabinet(kind: string, color: string, seed: string): string {
  if (kind === 'Veneer') return wood(color, seed)
  const gloss = kind === 'Acrylic' ? 0.55 : kind === 'Lacquer' ? 0.4 : kind === 'Duco' ? 0.22 : 0.08
  const grooves = kind === 'Charcoal Sheet' ? Array.from({ length: 16 }, (_, i) => `<rect x="${i * 50}" y="0" width="6" height="800" fill="#000" opacity=".25"/>`).join('') : ''
  const defs = `<linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${gloss}"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${gloss / 2}"/></linearGradient>${grain('g', 0.9, kind === 'HPL' ? 0.12 : 0.04, hashSeed(seed))}`
  return svg(`<rect width="800" height="800" fill="${color}"/><rect width="800" height="800" filter="url(#g)"/>${grooves}<rect width="800" height="800" fill="url(#gl)"/><rect x="20" y="20" width="370" height="760" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="3"/><rect x="410" y="20" width="370" height="760" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="3"/>`, 800, 800, defs)
}

export function wallPanel(kind: string, color: string, seed: string): string {
  const r = rng(hashSeed(seed))
  if (kind === 'Fluted Panel') return fluted(color, 40)
  if (kind === 'WPC') return svg(Array.from({ length: 8 }, (_, i) => `<rect x="${i * 100}" y="0" width="88" height="800" fill="${shade(color, (r() - 0.5) * 0.08)}"/>`).join(''), 800, 800).replace('<rect', `<rect width="800" height="800" fill="${shade(color, -0.55)}"/><rect`)
  if (kind === 'Moulding') return svg(`<rect width="800" height="800" fill="${color}"/>${[[60, 60, 680, 300], [60, 420, 680, 320]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${shade(color, -0.18)}" stroke-width="14"/><rect x="${x! + 7}" y="${y! + 7}" width="${w! - 14}" height="${h! - 14}" fill="none" stroke="${shade(color, 0.3)}" stroke-width="4"/>`).join('')}`)
  if (kind === 'Fabric Panel') return svg(`<rect width="800" height="800" fill="${shade(color, -0.3)}"/>${Array.from({ length: 16 }, (_, i) => `<rect x="${(i % 4) * 200 + 6}" y="${Math.floor(i / 4) * 200 + 6}" width="188" height="188" rx="18" fill="url(#t)"/>`).join('')}`, 800, 800,
    `<radialGradient id="t"><stop offset="0" stop-color="${shade(color, 0.2)}"/><stop offset="1" stop-color="${shade(color, -0.15)}"/></radialGradient>`)
  if (kind === 'Stone Cladding') {
    const blocks: string[] = []
    for (let y = 0; y < 800; y += 60 + r() * 30) for (let x = -r() * 80; x < 800; x += 90 + r() * 120) blocks.push(`<rect x="${r2(x + 3)}" y="${r2(y + 3)}" width="${r2(84 + r() * 110)}" height="${r2(54 + r() * 24)}" rx="4" fill="${shade(color, (r() - 0.5) * 0.3)}"/>`)
    return svg(`<rect width="800" height="800" fill="${shade(color, -0.5)}"/>${blocks.join('')}<rect width="800" height="800" filter="url(#g)"/>`, 800, 800, grain('g', 0.08, 0.25, hashSeed(seed)))
  }
  // PU Board: faux stone texture
  return svg(`<rect width="800" height="800" fill="${color}"/><rect width="800" height="800" fill="${color}" filter="url(#p)"/>`, 800, 800,
    `<filter id="p"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="5" seed="${hashSeed(seed) % 999}"/><feDiffuseLighting lighting-color="#fff" surfaceScale="4"><feDistantLight azimuth="30" elevation="45"/></feDiffuseLighting><feBlend in2="SourceGraphic" mode="multiply"/></filter>`)
}
