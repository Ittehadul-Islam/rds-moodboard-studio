import { useCallback, useEffect, useRef } from 'react'
import { api } from '@renderer/lib/api'
import { useBoard } from '@renderer/stores/boardStore'
import { toast } from '@renderer/components/ui/toast'

export const AUTOSAVE_DEBOUNCE_MS = 1500
export const AUTOSAVE_INTERVAL_MS = 10_000

/**
 * Autosave: debounced after each change + every 10 s while dirty. A crash-recovery journal is
 * written first (cheap, atomic), then the DB row + thumbnail. Returns `saveNow` for Ctrl+S.
 */
export function useAutosave(boardId: string, snapshot: () => string | null, readOnly: boolean): { saveNow: (opts?: { version?: string }) => Promise<void> } {
  const saving = useRef(false)
  const saveNow = useCallback(async (opts?: { version?: string }) => {
    if (readOnly || saving.current) return
    const st = useBoard.getState()
    if (st.boardId !== boardId) return
    const rev = st.revision
    const dirty = rev !== st.savedRevision
    if (!dirty && !opts?.version) return
    saving.current = true
    try {
      if (dirty) {
        const sceneJson = JSON.stringify(st.scene)
        await api('boards:journal', boardId, sceneJson)
        await api('boards:save', boardId, { sceneJson, thumb: snapshot() })
        useBoard.getState().markSaved(rev)
      }
      if (opts?.version) await api('versions:create', boardId, opts.version)
    } catch (e) {
      toast.error('Autosave failed', (e as Error).message)
    } finally { saving.current = false }
  }, [boardId, snapshot, readOnly])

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
