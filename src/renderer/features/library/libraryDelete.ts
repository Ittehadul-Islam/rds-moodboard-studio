import type { Asset, ImportBatch } from '@shared/library'
import { api } from '@renderer/lib/api'
import { confirmDialog } from '@renderer/components/ui/confirm'
import { toast } from '@renderer/components/ui/toast'
import { useBoard } from '@renderer/stores/boardStore'
import { useLibraryEvents } from './libraryEvents'

const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`
/** Saved boards using the items, plus the open board if it shows one and has not been saved since. */
async function boardsUsing(ids: string[]): Promise<number> {
  const saved = await api('assets:usageCount', ids)
  const set = new Set(ids)
  const open = useBoard.getState().boardId && useBoard.getState().scene.elements.some((e) => e.kind === 'image' && set.has(e.assetId))
  return saved || (open ? 1 : 0)
}
const usedNote = (boards: number): string => (boards ? `Used on ${plural(boards, 'moodboard')} — those spots will show “Missing image” until you replace them.` : 'Not used on any moodboard.')

/** Delete library items (with one confirmation that says where they are used). */
export async function deleteAssets(assets: Asset[]): Promise<boolean> {
  if (!assets.length) return false
  const ids = assets.map((a) => a.id)
  const boards = await boardsUsing(ids)
  const what = assets.length === 1 ? `“${assets[0]!.name}”` : plural(assets.length, 'item')
  if (!(await confirmDialog({ title: `Delete ${what} from the library?`, body: usedNote(boards), confirmLabel: 'Delete', danger: true }))) return false
  const n = await api('assets:deleteMany', ids)
  useLibraryEvents.getState().bump()
  toast.success(`Deleted ${plural(n, 'item')}`)
  return true
}

/** Remove everything one import added (a mistaken folder or file selection). `ask: false` skips the question when nothing uses it. */
export async function deleteBatch(b: Pick<ImportBatch, 'id' | 'label'>, opts: { ask?: boolean } = {}): Promise<boolean> {
  const u = await api('assets:batchUsage', b.id)
  if (!u.count) return false
  const boards = await boardsUsing(u.ids)
  if ((opts.ask ?? true) || boards) {
    if (!(await confirmDialog({ title: `Remove the import “${b.label}”?`, body: `${plural(u.count, 'item')} will be deleted from the library. ${usedNote(boards)}`, confirmLabel: 'Remove import', danger: true }))) return false
  }
  const n = await api('assets:deleteBatch', b.id)
  useLibraryEvents.getState().bump()
  toast.success(`Removed ${plural(n, 'item')}`, b.label)
  return true
}
