import { create } from 'zustand'
import type { Asset } from '@shared/library'

/** Cache of library assets referenced by the open board / pickers. Filled by the library feature (M3). */
interface AssetState {
  byId: Record<string, Asset>
  put: (assets: Asset[]) => void
  get: (id: string) => Asset | undefined
}
export const useAssets = create<AssetState>((set, get) => ({
  byId: {},
  put: (assets) => set({ byId: { ...get().byId, ...Object.fromEntries(assets.map((a) => [a.id, a])) } }),
  get: (id) => get().byId[id]
}))
