import { FileDown } from 'lucide-react'
import type { Route } from '@renderer/stores/uiStore'
import { Button } from '@renderer/components/ui/button'
import { api } from '@renderer/lib/api'
import { useExportDialog } from '@renderer/features/export/ExportDialog'

/** Header slot for project-level actions: export the whole project (PDF / PPTX); backup is added in M6. */
export function projectActions(projectId: string, _navigate: (r: Route) => void): React.JSX.Element | null {
  return (
    <Button data-testid="project-export" onClick={() => void api('projects:get', projectId).then((p) => useExportDialog.getState().open({ projectId, projectName: p?.name ?? 'Project', scope: 'project' }))}>
      <FileDown />Export
    </Button>
  )
}
