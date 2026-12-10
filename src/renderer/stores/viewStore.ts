import { create } from 'zustand'

/** Editor view state (not part of undo history or saved scene). */
interface ViewState {
  zoom: number // 1 = fit-to-screen baseline handled by CanvasView; absolute px per mm = BASE_PX_PER_MM * zoom
  panX: number
  panY: number
  showGrid: boolean
  snapEnabled: boolean
  editingTextId: string | null
  setZoom: (z: number, anchor?: { x: number; y: number }) => void
  setPan: (x: number, y: number) => void
  set: (p: Partial<Omit<ViewState, 'set' | 'setZoom' | 'setPan'>>) => void
}
export const BASE_PX_PER_MM = 2
export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 8

export const useView = create<ViewState>((set, get) => ({
  zoom: 1, panX: 40, panY: 40, showGrid: false, snapEnabled: true, editingTextId: null,
  setZoom: (z, anchor) => {
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))
    const s = get()
    if (anchor) {
      // keep the canvas point under the cursor fixed
      const k0 = BASE_PX_PER_MM * s.zoom, k1 = BASE_PX_PER_MM * zoom
      const mx = (anchor.x - s.panX) / k0, my = (anchor.y - s.panY) / k0
      set({ zoom, panX: anchor.x - mx * k1, panY: anchor.y - my * k1 })
    } else set({ zoom })
  },
  setPan: (panX, panY) => set({ panX, panY }),
  set: (p) => set(p)
}))
