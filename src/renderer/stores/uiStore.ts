import { create } from 'zustand'
import type { AppInfo } from '@shared/ipc'

export type Route =
  | { name: 'dashboard' }
  | { name: 'project'; projectId: string; spaceId?: string }
  | { name: 'editor'; boardId: string; projectId: string }
  | { name: 'present'; projectId: string; startBoardId?: string }
  | { name: 'library' }
  | { name: 'trash' }
  | { name: 'settings' }

interface UiState {
  route: Route
  history: Route[]
  info: AppInfo | null
  dark: boolean
  navigate: (r: Route) => void
  back: () => void
  setInfo: (i: AppInfo) => void
  setDark: (d: boolean) => void
}

export const useUi = create<UiState>((set, get) => ({
  route: { name: 'dashboard' },
  history: [],
  info: null,
  dark: false,
  navigate: (r) => set({ route: r, history: [...get().history.slice(-30), get().route] }),
  back: () => {
    const h = [...get().history]
    const prev = h.pop() ?? { name: 'dashboard' as const }
    set({ route: prev, history: h })
  },
  setInfo: (info) => set({ info }),
  setDark: (dark) => {
    document.documentElement.classList.toggle('dark', dark)
    set({ dark })
  }
}))
