import { api } from '@renderer/lib/api'
import { useAssets } from '@renderer/stores/assetStore'
import { editorExtensions } from '@renderer/features/editor/extensions'
import { setLoadBoardAssets } from '@renderer/features/editor/loadBoardAssets'
import { LibrarySidebar } from './LibrarySidebar'
import { AssetPicker, usePicker } from './AssetPicker'
import { useBoard } from '@renderer/stores/boardStore'
import { findCategory, findSegment } from '@shared/taxonomy'
import { importBlobs, importDataTransfer } from './importer'
import { placeAssets, replaceWithAsset } from './placeAsset'

/** Plug the asset library into the editor (sidebar, picker, external paste/drop). */
export function wireLibrary(): void {
  setLoadBoardAssets(async (scene) => {
    const ids = [...new Set(scene.elements.flatMap((e) => (e.kind === 'image' ? [e.assetId] : [])))]
    const missing = ids.filter((id) => !useAssets.getState().byId[id])
    if (missing.length) useAssets.getState().put(await api('assets:getMany', missing))
  })
  editorExtensions.leftPanel = () => (<><LibrarySidebar /><AssetPicker onPick={(a) => placeAssets(a)} onReplace={replaceWithAsset} /></>)
  editorExtensions.replaceElement = (id) => {
    const el = useBoard.getState().scene.elements.find((e) => e.id === id)
    if (el?.kind !== 'image') return
    const [, category] = el.meta.category.split('/')
    const segment = el.segment === 'branding' || !findSegment(el.segment) ? 'inspiration' : el.segment
    usePicker.getState().open({ segment, category: findCategory(segment, category ?? '') ? category : undefined, replaceId: id, replaceName: el.name })
  }
  editorExtensions.pasteExternal = (e, canvas) => {
    const files = [...(e.clipboardData?.items ?? [])].filter((i) => i.kind === 'file' && i.type.startsWith('image/')).map((i) => i.getAsFile()).filter((f): f is File => !!f)
    if (!files.length) return false
    void importBlobs(files, { segment: 'inspiration', category: 'hero' }).then((r) => placeAssets(r.assets))
    void canvas
    return true
  }
  editorExtensions.onDrop = async (e, payload, at) => {
    if (payload?.kind === 'asset') {
      const a = useAssets.getState().byId[payload.assetId] ?? (await api('assets:getMany', [payload.assetId]))[0]
      if (a) placeAssets([a], at)
      return
    }
    if (e.dataTransfer.files.length || [...e.dataTransfer.items].some((i) => i.kind === 'file')) {
      const r = await importDataTransfer(e.dataTransfer, { segment: 'inspiration', category: 'hero' })
      if (r) placeAssets(r.assets, at)
    }
  }
}
