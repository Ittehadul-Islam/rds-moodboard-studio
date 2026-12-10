import type { ThemeName } from '@shared/types'
import { useBoard } from '@renderer/stores/boardStore'

/** Theme picking is extended in M4 (auto-suggest palette, fonts, template, materials). */
export const themeHooks = {
  pick: (name: ThemeName): void => { useBoard.getState().commit('Theme', (d) => { d.title.style = name }) }
}
