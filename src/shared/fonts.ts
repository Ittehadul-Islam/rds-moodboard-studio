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
