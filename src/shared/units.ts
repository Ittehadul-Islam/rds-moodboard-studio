/** Physical/unit constants. Canvas works in millimetres; exporters convert. */
export const A3_MM = { w: 297, h: 420 } as const
export const EXPORT_DPI = 300
export const MM_PER_INCH = 25.4
export const PT_PER_INCH = 72
export const EMU_PER_INCH = 914400

export type Orientation = 'portrait' | 'landscape'

export function pageSizeMm(o: Orientation): { w: number; h: number } {
  return o === 'portrait' ? { w: A3_MM.w, h: A3_MM.h } : { w: A3_MM.h, h: A3_MM.w }
}
export const mmToPx = (mm: number, dpi = EXPORT_DPI): number => (mm / MM_PER_INCH) * dpi
export const mmToPt = (mm: number): number => (mm / MM_PER_INCH) * PT_PER_INCH
export const mmToIn = (mm: number): number => mm / MM_PER_INCH
export const mmToEmu = (mm: number): number => Math.round((mm / MM_PER_INCH) * EMU_PER_INCH)

/** A3 at 300 DPI → 3508 × 4961 px (portrait). */
export function pagePixels(o: Orientation, dpi = EXPORT_DPI): { w: number; h: number } {
  const s = pageSizeMm(o)
  return { w: Math.round(mmToPx(s.w, dpi)), h: Math.round(mmToPx(s.h, dpi)) }
}
