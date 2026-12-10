import { nanoid } from 'nanoid'
import type { ImageElement, ItemMeta, OrnamentElement, Segment, ShapeElement, SwatchElement, TextElement } from './scene'
import { ornamentByKey } from './ornaments'

const base = (segment: Segment, name: string, x: number, y: number, w: number, h: number) => ({
  id: nanoid(10), name, segment, x, y, w, h, rotation: 0, opacity: 1, locked: false, hidden: false, groupId: null, shadow: null
})

/** Item labels may be wider than narrow objects so names don't wrap into many lines (canvas + exports share this). */
export const labelWidth = (w: number, fixed?: number | null): number => fixed ?? Math.max(w, 30)
/** Swatch caption size scales down for small swatches. */
export const swatchFont = (w: number): number => Math.min(2.5, Math.max(1.7, w / 4.5))

export const emptyMeta = (m: Partial<ItemMeta> = {}): ItemMeta => ({ code: '', supplier: '', finish: '', notes: '', category: '', colorTemp: '', ...m })

export function makeText(o: Partial<TextElement> & { text: string }): TextElement {
  return {
    ...base('text', o.text.slice(0, 40) || 'Text', 20, 20, 120, 14), kind: 'text', fontFamily: 'Cormorant Garamond', fontSize: 8,
    fontStyle: 'normal', align: 'left', color: '#2b2520', letterSpacing: 0, lineHeight: 1.2, ...o
  }
}

export function makeShape(shape: ShapeElement['shape'], o: Partial<ShapeElement> = {}): ShapeElement {
  const name = { rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line', arch: 'Arch' }[shape]
  return {
    ...base('ornament', name, 40, 40, shape === 'line' ? 120 : 60, shape === 'line' ? 1 : shape === 'arch' ? 80 : 60),
    kind: 'shape', shape, fill: shape === 'line' ? '#a8834f' : '#e9dfd1', stroke: '', strokeWidth: 0, radius: 0, ...o
  }
}

export function makeSwatch(color: string, o: Partial<SwatchElement> = {}): SwatchElement {
  return { ...base('palette', color.toUpperCase(), 20, 20, 22, 22), kind: 'swatch', color, shape: 'circle', showHex: true, colorName: '', showName: true, ...o }
}

export function makeOrnament(key: string, o: Partial<OrnamentElement> = {}): OrnamentElement {
  const orn = ornamentByKey(key)
  const w = 100
  return { ...base('ornament', orn.name, 40, 40, w, Math.max(1, (w * orn.vb[1]) / orn.vb[0])), kind: 'ornament', ornament: orn.key, color: '#a8834f', ...o }
}

export function makeImage(assetId: string, name: string, segment: Segment, o: Partial<ImageElement> = {}): ImageElement {
  return {
    ...base(segment, name, 30, 30, 70, 70), kind: 'image', assetId, mask: 'none', radius: 0, crop: null, meta: emptyMeta(),
    label: { visible: segment !== 'inspiration' && segment !== 'logo', fontFamily: 'Montserrat', fontSize: 2.6, color: '#3b3530', uppercase: true, width: null },
    glow: false, ...o
  }
}
