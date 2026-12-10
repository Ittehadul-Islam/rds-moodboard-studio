import { useEffect } from 'react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { useUi } from '@renderer/stores/uiStore'
import { api } from '@renderer/lib/api'
import { Toaster } from '@renderer/components/ui/toast'
import { ConfirmHost } from '@renderer/components/ui/confirm'
import { Dashboard } from '@renderer/features/dashboard/Dashboard'
import { ProjectView } from '@renderer/features/projects/ProjectView'
import { TrashView } from '@renderer/features/trash/TrashView'
import { SettingsView } from '@renderer/features/settings/SettingsView'
import { EditorRoute } from '@renderer/features/editor/EditorRoute'
import { RecoveryPrompt } from './RecoveryPrompt'
import { ReadOnlyBanner } from './ReadOnlyBanner'

export function App(): React.JSX.Element {
  const { route, setInfo, setDark, info } = useUi()

  useEffect(() => {
    void api('app:info').then((i) => {
      setInfo(i)
      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      setDark(i.theme === 'dark' || (i.theme === 'system' && mq.matches))
    })
  }, [setInfo, setDark])

  if (!info) return <div className="grid h-full place-items-center font-display text-3xl text-ink-3">RDS Moodboard Studio</div>

  return (
    <Tooltip.Provider>
      <div className="flex h-full flex-col">
        <ReadOnlyBanner />
        <div className="min-h-0 flex-1">
          {route.name === 'dashboard' && <Dashboard />}
          {route.name === 'project' && <ProjectView key={route.projectId} projectId={route.projectId} />}
          {route.name === 'editor' && <EditorRoute key={route.boardId} boardId={route.boardId} projectId={route.projectId} />}
          {route.name === 'trash' && <TrashView />}
          {route.name === 'settings' && <SettingsView />}
        </div>
      </div>
      <RecoveryPrompt />
      <ConfirmHost />
      <Toaster />
    </Tooltip.Provider>
  )
}
