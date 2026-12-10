export const COLOR_TEMPS = ['2700K', '3000K', '4000K', '6000K'] as const
export type ColorTemp = (typeof COLOR_TEMPS)[number]
/** Approximate on-screen tint of each colour temperature (tag + warm-glow preview). */
export const TEMP_COLOR: Record<ColorTemp, string> = { '2700K': '#ffa04d', '3000K': '#ffb874', '4000K': '#ffe2bf', '6000K': '#dbe7ff' }
export const TEMP_LABEL: Record<ColorTemp, string> = { '2700K': 'Warm white', '3000K': 'Soft white', '4000K': 'Neutral white', '6000K': 'Daylight' }
