import { useCallback, useEffect, useRef } from 'react'
import { api } from '@renderer/lib/api'
import { useBoard } from '@renderer/stores/boardStore'
import { toast } from '@renderer/components/ui/toast'
import { onBeforeClose } from '@renderer/lib/beforeClose'

export const AUTOSAVE_DEBOUNCE_MS = 1500
export const AUTOSAVE_INTERVAL_MS = 10_000

/**
 * Autosave: debounced after each change + every 10 s while dirty. A crash-recovery journal is
 * written first (cheap, atomic), then the DB row + thumbnail. Returns `saveNow` for Ctrl+S.
 */
export function useAutosave(boardId: string, snapshot: () => string | null, readOnly: boolean): { saveNow: (opts?: { version?: string }) => Promise<boolean> } {
  // saves run one after another: a save requested while another runs waits for it, then saves what is new
  const queue = useRef<Promise<boolean>>(Promise.resolve(true))
  const saveNow = useCallback((opts?: { version?: string }): Promise<boolean> => {
    const run = async (): Promise<boolean> => {
      if (readOnly) return false
      const st = useBoard.getState()
      if (st.boardId !== boardId) return false
      const rev = st.revision
      const dirty = rev !== st.savedRevision
      if (!dirty && !opts?.version) return true
      try {
        if (dirty) {
          const sceneJson = JSON.stringify(st.scene)
          await api('boards:journal', boardId, sceneJson)
          await api('boards:save', boardId, { sceneJson, thumb: snapshot() })
          useBoard.getState().markSaved(rev)
        }
        if (opts?.version) await api('versions:create', boardId, opts.version)
        return true
      } catch (e) {
        toast.error('Saving failed', (e as Error).message)
        return false
      }
    }
    const next = queue.current.then(run, run)
    queue.current = next
    return next
  }, [boardId, snapshot, readOnly])
  // flush unsaved edits when the window closes
  useEffect(() => onBeforeClose(() => saveNow().then(() => undefined)), [saveNow])

  const revision = useBoard((s) => s.revision)
  useEffect(() => {
    if (revision === 0) return
    const t = setTimeout(() => void saveNow(), AUTOSAVE_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [revision, saveNow])
  useEffect(() => {
    const t = setInterval(() => void saveNow(), AUTOSAVE_INTERVAL_MS)
    return () => { clearInterval(t); void saveNow() }
  }, [saveNow])
  return { saveNow }
}
