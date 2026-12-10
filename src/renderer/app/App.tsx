import { useEffect } from 'react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { useUi } from '@renderer/stores/uiStore'
import { api } from '@renderer/lib/api'
import { toast } from '@renderer/components/ui/toast'
import { installBeforeClose } from '@renderer/lib/beforeClose'
import { Toaster } from '@renderer/components/ui/toast'
import { ConfirmHost } from '@renderer/components/ui/confirm'
import { ExportDialog } from '@renderer/features/export/ExportDialog'
import { PresentView } from '@renderer/features/present/PresentView'
import { OnboardingTour } from '@renderer/features/onboarding/OnboardingTour'
import { handleOpenedFile } from '@renderer/features/backup/backup'
import { Dashboard } from '@renderer/features/dashboard/Dashboard'
import { ProjectView } from '@renderer/features/projects/ProjectView'
import { TrashView } from '@renderer/features/trash/TrashView'
import { SettingsView } from '@renderer/features/settings/SettingsView'
import { EditorRoute } from '@renderer/features/editor/EditorRoute'
import { LibraryManager } from '@renderer/features/library/LibraryManager'
import { RecoveryPrompt } from './RecoveryPrompt'
import { ErrorBoundary } from '@renderer/components/ErrorBoundary'
import { ReadOnlyBanner } from './ReadOnlyBanner'
import { useCustomSegments } from '@renderer/features/library/customSegments'

export function App(): React.JSX.Element {
  const { route, setInfo, setDark, info } = useUi()

  useEffect(() => {
    void api('app:info').then((i) => {
      setInfo(i)
      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      setDark(i.theme === 'dark' || (i.theme === 'system' && mq.matches))
    })
  }, [setInfo, setDark])
  // .rdsmood / .rdslib opened from Explorer
  useEffect(() => {
    if (!info) return
    void api('app:takeOpenFile').then((f) => { if (f) void handleOpenedFile(f) })
    return window.rds.on('app:openFile', ({ path }) => { void handleOpenedFile(path) })
  }, [info])
  useEffect(() => installBeforeClose(), [])
  useEffect(() => { if (info) void useCustomSegments.getState().load() }, [info])
  // another PC took over the shared data folder → read-only from now on
  useEffect(() => window.rds.on('app:readOnly', ({ heldBy }) => {
    const ui = useUi.getState()
    if (ui.info) ui.setInfo({ ...ui.info, readOnly: true, lockHeldBy: heldBy })
    toast.error('Switched to read-only', `${heldBy} has taken over the shared data folder. Changes from the last moments may not be saved.`)
  }), [])

  if (!info) return <div className="grid h-full place-items-center font-display text-3xl text-ink-3">RDS Moodboard Studio</div>

  return (
    <Tooltip.Provider>
      <div className="flex h-full flex-col">
        <ReadOnlyBanner />
        <div className="min-h-0 flex-1"><ErrorBoundary key={JSON.stringify(route)}>
          {route.name === 'dashboard' && <Dashboard />}
          {route.name === 'project' && <ProjectView key={route.projectId} projectId={route.projectId} />}
          {route.name === 'editor' && <EditorRoute key={route.boardId} boardId={route.boardId} projectId={route.projectId} />}
          {route.name === 'library' && <LibraryManager />}
          {route.name === 'trash' && <TrashView />}
          {route.name === 'settings' && <SettingsView />}
          {route.name === 'present' && <PresentView projectId={route.projectId} startBoardId={route.startBoardId} />}
        </ErrorBoundary></div>
      </div>
      <RecoveryPrompt />
      <ConfirmHost />
      <ExportDialog />
      <OnboardingTour />
      <Toaster />
    </Tooltip.Provider>
  )
}
