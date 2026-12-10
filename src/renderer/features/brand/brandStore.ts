import { create } from 'zustand'
import { applyBranding, refreshTitleBlock, removeBranding, type BrandKit } from '@shared/brand'
import type { Asset } from '@shared/library'
import { api } from '@renderer/lib/api'
import { useBoard } from '@renderer/stores/boardStore'
import { useAssets } from '@renderer/stores/assetStore'

export const useBrand = create<{ kit: BrandKit | null; load: () => Promise<BrandKit>; save: (k: BrandKit) => Promise<void> }>((set, get) => ({
  kit: null,
  load: async () => { const k = get().kit ?? await api('brand:get'); set({ kit: k }); return k },
  save: async (k) => { set({ kit: await api('brand:save', k) }) }
}))

async function logoAsset(kit: BrandKit): Promise<Asset | null> {
  if (!kit.logoAssetId) return null
  const [a] = await api('assets:getMany', [kit.logoAssetId])
  if (a) useAssets.getState().put([a])
  return a ?? null
}

/** Apply (or re-apply) the office brand kit to the open board. */
export async function applyBrandToBoard(): Promise<void> {
  const kit = await useBrand.getState().load()
  const logo = await logoAsset(kit)
  const scene = useBoard.getState().scene
  const next = applyBranding(scene, logo ? kit : { ...kit, logoAssetId: null }, logo && logo.height ? logo.width / logo.height : null, logo?.name)
  useBoard.getState().replaceScene(next, 'Apply brand kit')
}
export function removeBrandFromBoard(): void {
  useBoard.getState().replaceScene(removeBranding(useBoard.getState().scene), 'Remove branding')
}
/** Edit a title field and keep the title block text in step. */
export function setTitleField(field: string, value: string): void {
  const kit = useBrand.getState().kit
  useBoard.getState().commit('Edit title block', (d) => {
    (d.title as Record<string, string | undefined>)[field] = value || undefined
    if (kit) { const r = refreshTitleBlock(d as never, kit); d.elements = r.elements as never }
  }, `title-${field}`)
}
