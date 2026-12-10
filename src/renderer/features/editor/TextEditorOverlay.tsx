import { useEffect, useRef, useState } from 'react'
import type { TextElement } from '@shared/scene'
import { withFallback } from '@shared/fonts'
import { useBoard } from '@renderer/stores/boardStore'
import { useView } from '@renderer/stores/viewStore'

/** In-place text editing: a textarea positioned and styled over the Konva text node. */
export function TextEditorOverlay({ el, k, panX, panY }: { el: TextElement; k: number; panX: number; panY: number }): React.JSX.Element {
  const [val, setVal] = useState(el.text)
  const ta = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { ta.current?.focus(); ta.current?.select() }, [])
  const done = (save: boolean): void => {
    if (save && val !== el.text) useBoard.getState().update(el.id, { text: val, name: val.split('\n')[0]!.slice(0, 40) || 'Text' })
    useView.getState().set({ editingTextId: null })
  }
  return (
    <textarea ref={ta} value={val} data-testid="text-editor" onChange={(e) => setVal(e.target.value)} onBlur={() => done(true)}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') done(false); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) done(true) }}
      className="absolute resize-none overflow-hidden border border-dashed border-brass bg-transparent p-0 outline-none"
      style={{
        left: panX + el.x * k, top: panY + el.y * k, width: el.w * k, minHeight: el.h * k, transform: `rotate(${el.rotation}deg)`, transformOrigin: 'top left',
        fontFamily: withFallback(el.fontFamily), fontSize: el.fontSize * k, lineHeight: el.lineHeight, color: el.color, textAlign: el.align,
        letterSpacing: el.letterSpacing * k, fontWeight: el.fontStyle.includes('bold') ? 600 : 400, fontStyle: el.fontStyle.includes('italic') ? 'italic' : 'normal'
      }} />
  )
}
