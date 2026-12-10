import { FileDown, MonitorPlay } from 'lucide-react'
import { editorExtensions } from '@renderer/features/editor/extensions'
import { Button } from '@renderer/components/ui/button'
import { useUi } from '@renderer/stores/uiStore'
import { api } from '@renderer/lib/api'
import { useExportDialog } from './ExportDialog'

/** Export button in the editor toolbar (keeps whatever an earlier milestone put there). */
export function wireExport(): void {
  const prev = editorExtensions.toolbarRight
  editorExtensions.toolbarRight = (board, canvas) => (
    <>
      {prev?.(board, canvas)}
      <Button size="sm" variant="ghost" data-testid="present-open" title="Present (fullscreen)" onClick={() => {
        const r = useUi.getState().route
        if (r.name === 'editor') useUi.getState().navigate({ name: 'present', projectId: r.projectId, startBoardId: board.id })
      }}><MonitorPlay />Present</Button>
      <Button size="sm" variant="primary" data-testid="export-open" onClick={() => {
        const r = useUi.getState().route
        if (r.name !== 'editor') return
        void api('projects:get', r.projectId).then((p) => useExportDialog.getState().open({ projectId: r.projectId, projectName: p?.name ?? 'Project', boardId: board.id, boardName: board.name }))
      }}><FileDown />Export</Button>
    </>
  )
}
