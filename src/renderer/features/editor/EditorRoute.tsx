import { ArrowLeft } from 'lucide-react'
import { useUi } from '@renderer/stores/uiStore'
import { Button } from '@renderer/components/ui/button'

/** Placeholder until M2 lands the canvas editor. */
export function EditorRoute({ boardId: _boardId, projectId }: { boardId: string; projectId: string }): React.JSX.Element {
  const navigate = useUi((s) => s.navigate)
  return <div className="p-10"><Button onClick={() => navigate({ name: 'project', projectId })}><ArrowLeft />Back</Button></div>
}
