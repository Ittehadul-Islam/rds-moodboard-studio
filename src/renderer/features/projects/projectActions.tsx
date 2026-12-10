import { Archive, FileDown, MonitorPlay } from 'lucide-react'
import type { Route } from '@renderer/stores/uiStore'
import { Button } from '@renderer/components/ui/button'
import { Tip } from '@renderer/components/ui/misc'
import { api } from '@renderer/lib/api'
import { useExportDialog } from '@renderer/features/export/ExportDialog'
import { backupProject } from '@renderer/features/backup/backup'

/** Project header actions: present, export (PDF/PPTX of all boards), back up as .rdsmood. */
export function projectActions(projectId: string, navigate: (r: Route) => void): React.JSX.Element | null {
  return (
    <div className="flex gap-2">
      <Tip label="Back up / share this project as one .rdsmood file"><Button data-testid="project-backup" variant="ghost" onClick={() => void backupProject(projectId)}><Archive />Back up</Button></Tip>
      <Button data-testid="project-export" onClick={() => void api('projects:get', projectId).then((p) => useExportDialog.getState().open({ projectId, projectName: p?.name ?? 'Project', scope: 'project' }))}><FileDown />Export</Button>
      <Button data-testid="project-present" variant="primary" onClick={() => navigate({ name: 'present', projectId })}><MonitorPlay />Present</Button>
    </div>
  )
}
