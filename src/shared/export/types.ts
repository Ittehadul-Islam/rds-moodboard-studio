import type { Segment } from '../scene'

export const EXPORT_FORMATS = ['pdf', 'png', 'jpeg', 'psd', 'pptx'] as const
export type ExportFormat = (typeof EXPORT_FORMATS)[number]
export const FORMAT_EXT: Record<ExportFormat, string> = { pdf: 'pdf', png: 'png', jpeg: 'jpg', psd: 'psd', pptx: 'pptx' }
export const FORMAT_LABEL: Record<ExportFormat, string> = { pdf: 'PDF (print)', png: 'PNG image', jpeg: 'JPEG image', psd: 'Photoshop PSD (layered)', pptx: 'PowerPoint PPTX (editable)' }

export interface Rect { x: number; y: number; w: number; h: number }
/** Pixels of one element (or page) at export resolution. png/jpeg are encoded files, rgba is raw pixel data. */
export interface Raster { width: number; height: number; png?: Uint8Array; jpeg?: Uint8Array; rgba?: Uint8ClampedArray; opaque?: boolean }

/** A block of text laid out exactly as the canvas drew it. All lengths in mm. */
export interface TextRun {
  id: string
  name: string
  role: 'text' | 'label'
  font: string
  bold: boolean
  italic: boolean
  size: number
  color: string
  opacity: number
  align: 'left' | 'center' | 'right'
  letterSpacing: number
  lineHeight: number
  /** distance from the top of a line box to the baseline */
  baseline: number
  lines: { text: string; width: number }[]
  /** box origin (= rotation origin, like Konva) and size */
  x: number
  y: number
  w: number
  h: number
  rotation: number
  /** pixels of this text alone: used by PSD and as PDF fallback when a script needs shaping */
  raster?: Raster
  rasterRect?: Rect
}

export interface VectorShape { shape: 'rect' | 'ellipse' | 'line'; fill: string; stroke: string; strokeWidth: number; radius: number; x: number; y: number; w: number; h: number; rotation: number; opacity: number }

export interface ExportItem {
  id: string
  name: string
  segment: Segment
  kind: 'image' | 'text' | 'shape' | 'swatch' | 'ornament'
  /** PSD folder path, e.g. ["Materials", "Tiles"] */
  folder: string[]
  /** where the raster sits on the page (axis aligned, includes rotation/shadow) */
  rect: Rect
  raster?: Raster
  text?: TextRun
  label?: TextRun
  vector?: VectorShape
  swatch?: { color: string; name: string; showHex: boolean }
}

export interface ExportPage {
  name: string
  w: number
  h: number
  background: string
  items: ExportItem[]
  /** whole page, flattened (PNG/JPEG export and PSD composite) */
  flat?: Raster
}

export const MM_TO_PT = 72 / 25.4
export const MM_TO_IN = 1 / 25.4
export const hexToRgb01 = (hex: string): { r: number; g: number; b: number } => {
  const h = /^#?([0-9a-f]{6})/i.exec(hex)?.[1] ?? '000000'
  const n = parseInt(h, 16)
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 }
}
// eslint-disable-next-line no-control-regex
export const safeFileName = (s: string): string => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Moodboard'
