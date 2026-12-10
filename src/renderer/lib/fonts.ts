import { FONTS } from '@shared/fonts'

let ready: Promise<void> | null = null
/** Make sure every bundled face is decoded before Konva measures/draws text. */
export function ensureFonts(): Promise<void> {
  ready ??= Promise.all(FONTS.flatMap((f) => f.weights.flatMap((w) => [
    document.fonts.load(`${w} 20px "${f.family}"`, f.category === 'bangla' ? 'অআ' : 'Aa'),
    ...(f.italic ? [document.fonts.load(`italic ${w} 20px "${f.family}"`)] : [])
  ]))).then(() => undefined).catch(() => undefined)
  return ready
}
