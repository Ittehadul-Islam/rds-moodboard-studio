import { useEffect, useState } from 'react'
import type { BoardMeta } from '@shared/types'
import { parseScene } from '@shared/scene'
import { api } from '@renderer/lib/api'
import { ensureFonts } from '@renderer/lib/fonts'
import { useUi } from '@renderer/stores/uiStore'
import { useBoard } from '@renderer/stores/boardStore'
import { toast } from '@renderer/components/ui/toast'
import { Editor } from './Editor'
import { loadBoardAssets } from './loadBoardAssets'

export function EditorRoute({ boardId, projectId }: { boardId: string; projectId: string }): React.JSX.Element {
  const navigate = useUi((s) => s.navigate)
  const readOnly = useUi((s) => s.info?.readOnly ?? false)
  const [board, setBoard] = useState<BoardMeta | null>(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let alive = true
    void (async () => {
      const b = await api('boards:get', boardId)
      if (!alive) return
      if (!b) { setMissing(true); return }
      const { scene, error } = parseScene(b.sceneJson)
      if (error) toast.error('This moodboard could not be read fully', 'A blank page was opened. Restore an earlier version from history.')
      await Promise.all([ensureFonts(), loadBoardAssets(scene)])
      if (!alive) return
      useBoard.getState().load(b.id, scene)
      const { sceneJson: _s, ...meta } = b
      setBoard(meta)
    })()
    return () => { alive = false }
  }, [boardId])
  if (missing) return <div className="p-10">Moodboard not found.</div>
  if (!board) return <div className="grid h-full place-items-center font-display text-2xl text-ink-3">Opening moodboard…</div>
  return <Editor board={board} readOnly={readOnly} onBoardChanged={setBoard} onBack={() => navigate({ name: 'project', projectId, spaceId: board.spaceId })} />
}
