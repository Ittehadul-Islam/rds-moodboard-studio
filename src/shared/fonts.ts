/** Fonts bundled with the app (SIL Open Font License, via @fontsource). Used by canvas, PDF, PPTX and PSD. */
export interface FontDef { family: string; category: 'serif' | 'sans' | 'script' | 'bangla'; weights: number[]; italic: boolean }

export const FONTS: FontDef[] = [
  { family: 'Cormorant Garamond', category: 'serif', weights: [400, 600], italic: true },
  { family: 'Playfair Display', category: 'serif', weights: [400, 600], italic: true },
  { family: 'Montserrat', category: 'sans', weights: [400, 500, 600, 700], italic: false },
  { family: 'Great Vibes', category: 'script', weights: [400], italic: false },
  { family: 'Noto Sans Bengali', category: 'bangla', weights: [400, 600], italic: false }
]
export const FONT_FAMILIES = FONTS.map((f) => f.family)
/** Bangla glyphs are not in the Latin fonts → always chain the Bangla font as fallback. */
export const withFallback = (family: string): string => `"${family}", "Noto Sans Bengali", sans-serif`

const FILE_STEM: Record<string, string> = {
  'Cormorant Garamond': 'CormorantGaramond', 'Playfair Display': 'PlayfairDisplay', Montserrat: 'Montserrat', 'Great Vibes': 'GreatVibes', 'Noto Sans Bengali': 'NotoSansBengali'
}
/** TTF shipped in src/renderer/assets/fonts for exports. Bold = SemiBold 600 (what the canvas draws). */
export function fontFile(family: string, bold: boolean, italic: boolean): string {
  const stem = FILE_STEM[family] ?? 'Montserrat'
  if (stem === 'GreatVibes') return 'GreatVibes_400Regular.ttf'
  if (stem === 'NotoSansBengali') return bold ? 'NotoSansBengali_600SemiBold.ttf' : 'NotoSansBengali_400Regular.ttf'
  return `${stem}_${bold ? '600SemiBold' : '400Regular'}${italic ? '_Italic' : ''}.ttf`
}
export const ALL_FONT_FILES = [...new Set(FONTS.flatMap((f) => [false, true].flatMap((b) => [false, true].map((i) => fontFile(f.family, b, i)))))]
/** PostScript name for PSD/PPTX text layers. */
export function postScriptName(family: string, bold: boolean, italic: boolean): string {
  const stem = FILE_STEM[family] ?? 'Montserrat'
  const w = stem === 'GreatVibes' ? 'Regular' : bold ? 'SemiBold' : 'Regular'
  return `${stem}-${w === 'Regular' && italic ? 'Italic' : italic ? `${w}Italic` : w}`
}
/** Scripts the PDF writer cannot shape (it has no OpenType layout) → those texts are embedded as 300 DPI images. */
export const needsShaping = (s: string): boolean => [...s].some((ch) => { const c = ch.codePointAt(0)!; return (c >= 0x0900 && c <= 0x09ff) || (c >= 0x0600 && c <= 0x06ff) })
