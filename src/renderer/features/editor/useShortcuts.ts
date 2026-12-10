import { useEffect } from 'react'
import { useBoard } from '@renderer/stores/boardStore'
import { useView } from '@renderer/stores/viewStore'

export interface ShortcutActions { save: () => void; fit: () => void; pasteExternal?: (e: ClipboardEvent) => boolean }

const isTyping = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
}

export function useShortcuts(a: ShortcutActions): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isTyping(e.target)) return
      const b = useBoard.getState(), v = useView.getState()
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const run = (f: () => void): void => { e.preventDefault(); f() }
      if (mod && key === 'z' && !e.shiftKey) return run(b.undo)
      if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) return run(b.redo)
      if (mod && key === 's') return run(a.save)
      if (mod && key === 'c') return run(b.copy)
      if (mod && key === 'x') return run(b.cut)
      if (mod && key === 'd') return run(() => b.duplicate())
      if (mod && key === 'a') return run(b.selectAll)
      if (mod && key === 'g') return run(e.shiftKey ? b.ungroup : b.group)
      if (mod && key === 'l') return run(() => b.toggleLock())
      if (mod && key === ']') return run(() => b.reorder(e.shiftKey ? 'front' : 'forward'))
      if (mod && key === '[') return run(() => b.reorder(e.shiftKey ? 'back' : 'backward'))
      if (mod && (key === '=' || key === '+')) return run(() => v.setZoom(v.zoom * 1.2))
      if (mod && key === '-') return run(() => v.setZoom(v.zoom / 1.2))
      if (mod && key === '0') return run(a.fit)
      if (key === 'delete' || key === 'backspace') return run(() => b.remove())
      if (key === 'escape') return run(() => b.select([]))
      const step = e.shiftKey ? 10 : 1
      if (key === 'arrowleft') return run(() => b.nudge(-step, 0))
      if (key === 'arrowright') return run(() => b.nudge(step, 0))
      if (key === 'arrowup') return run(() => b.nudge(0, -step))
      if (key === 'arrowdown') return run(() => b.nudge(0, step))
    }
    // Paste: external images/files first (handled by library importer, M3), else internal clipboard.
    const onPaste = (e: ClipboardEvent): void => {
      if (isTyping(e.target)) return
      if (a.pasteExternal?.(e)) { e.preventDefault(); return }
      if (useBoard.getState().clipboard.length) { e.preventDefault(); useBoard.getState().paste() }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('paste', onPaste)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('paste', onPaste) }
  }, [a])
}
