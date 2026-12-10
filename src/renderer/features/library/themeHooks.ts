import type { ThemeName } from '@shared/types'
import { useThemeDialog } from '@renderer/features/templates/ThemeDialog'

/** Picking a theme opens the suggestion dialog (palette, fonts, background, template, materials — each optional). */
export const themeHooks = {
  pick: (name: ThemeName): void => { useThemeDialog.getState().open(name) }
}
