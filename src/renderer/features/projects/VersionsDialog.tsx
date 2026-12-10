import { History, RotateCcw } from 'lucide-react'
import type { BoardMeta } from '@shared/types'
import { api, useQuery } from '@renderer/lib/api'
import { Dialog } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import { Empty } from '@renderer/components/ui/misc'
import { confirmDialog } from '@renderer/components/ui/confirm'
import { toast } from '@renderer/components/ui/toast'
import { formatDate } from '@renderer/lib/utils'

export function VersionsDialog({ board, onClose, onRestored }: { board: BoardMeta | null; onClose: () => void; onRestored: () => void }): React.JSX.Element {
  const versions = useQuery(() => (board ? api('versions:list', board.id) : Promise.resolve([])), [board?.id])
  return (
    <Dialog open={!!board} onOpenChange={(o) => { if (!o) onClose() }} title="Version history" description={board?.name} className="w-[min(760px,94vw)]">
      {versions.data?.length === 0 ? <Empty icon={<History />} title="No saved versions">Use “Save version” in the editor, or change the status, to keep a snapshot.</Empty> : (
        <div className="grid max-h-[60vh] grid-cols-3 gap-4 overflow-y-auto pr-1" data-testid="versions-list">
          {versions.data?.map((v) => (
            <div key={v.id} className="overflow-hidden rounded-lg border border-line bg-paper">
              <div className="aspect-[3/4] bg-paper-2">{v.thumb ? <img src={v.thumb} alt="" className="size-full object-cover object-top" /> : null}</div>
              <div className="p-2.5">
                <div className="truncate font-medium" title={v.label}>{v.label}</div>
                <div className="text-[11px] text-ink-3">{formatDate(v.createdAt)} · {new Date(v.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                <Button size="sm" className="mt-2 w-full" data-testid="version-restore" onClick={async () => {
                  if (!(await confirmDialog({ title: 'Restore this version?', body: 'The current board is saved to history first, so you can undo this.', confirmLabel: 'Restore' }))) return
                  await api('versions:restore', v.id); toast.success('Version restored', v.label); onRestored(); versions.reload()
                }}><RotateCcw />Restore</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Dialog>
  )
}
