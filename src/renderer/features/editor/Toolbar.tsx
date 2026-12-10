import { ArrowLeft, Check, Grid3x3, History, Loader2, Magnet, Maximize, Redo2, Save, Undo2, ZoomIn, ZoomOut } from 'lucide-react'
import type { ReactNode } from 'react'
import type { BoardMeta } from '@shared/types'
import { useBoard } from '@renderer/stores/boardStore'
import { useView } from '@renderer/stores/viewStore'
import { Button } from '@renderer/components/ui/button'
import { Tip } from '@renderer/components/ui/misc'
import { cn } from '@renderer/lib/utils'

function TB({ label, shortcut, onClick, children, active, disabled, testId }: { label: string; shortcut?: string; onClick: () => void; children: ReactNode; active?: boolean; disabled?: boolean; testId?: string }): React.JSX.Element {
  return (
    <Tip label={<span>{label}{shortcut ? <span className="ml-2 opacity-60">{shortcut}</span> : null}</span>}>
      <Button size="icon" variant="ghost" aria-label={label} data-testid={testId} disabled={disabled} onClick={onClick} className={cn(active && 'bg-brass-soft text-ink')}>{children}</Button>
    </Tip>
  )
}

export function Toolbar({ board, onBack, onSave, onSaveVersion, onFit, right, onRename }: {
  board: BoardMeta; onBack: () => void; onSave: () => void; onSaveVersion: () => void; onFit: () => void; right?: ReactNode; onRename: (name: string) => void
}): React.JSX.Element {
  const canUndo = useBoard((s) => s.past.length > 0)
  const canRedo = useBoard((s) => s.future.length > 0)
  const dirty = useBoard((s) => s.revision !== s.savedRevision)
  const { undo, redo } = useBoard()
  const { zoom, setZoom, showGrid, snapEnabled, set } = useView()
  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line bg-card px-2">
      <TB label="Back to project" onClick={onBack} testId="editor-back"><ArrowLeft /></TB>
      <input defaultValue={board.name} key={board.name} aria-label="Moodboard name" data-testid="board-name"
        className="ml-1 h-8 w-56 truncate rounded-md bg-transparent px-2 font-display text-[18px] font-semibold outline-none hover:bg-paper-2 focus:bg-paper-2"
        onBlur={(e) => { if (e.target.value.trim() && e.target.value !== board.name) onRename(e.target.value.trim()) }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
      <span className="flex w-20 items-center gap-1 text-[11px] text-ink-3 [&_svg]:size-3.5" data-testid="save-status">{dirty ? <><Loader2 className="animate-spin" />Saving…</> : <><Check />Saved</>}</span>
      <div className="mx-2 h-6 w-px bg-line" />
      <TB label="Undo" shortcut="Ctrl+Z" onClick={undo} disabled={!canUndo} testId="undo"><Undo2 /></TB>
      <TB label="Redo" shortcut="Ctrl+Y" onClick={redo} disabled={!canRedo} testId="redo"><Redo2 /></TB>
      <div className="mx-2 h-6 w-px bg-line" />
      <TB label="Zoom out" shortcut="Ctrl+-" onClick={() => setZoom(zoom / 1.2)}><ZoomOut /></TB>
      <button className="w-12 text-center text-[12px] tabular-nums text-ink-2 hover:text-ink" onClick={onFit} title="Fit (Ctrl+0)">{Math.round(zoom * 100)}%</button>
      <TB label="Zoom in" shortcut="Ctrl+=" onClick={() => setZoom(zoom * 1.2)}><ZoomIn /></TB>
      <TB label="Fit to screen" shortcut="Ctrl+0" onClick={onFit}><Maximize /></TB>
      <TB label="Grid" onClick={() => set({ showGrid: !showGrid })} active={showGrid} testId="toggle-grid"><Grid3x3 /></TB>
      <TB label="Smart guides" onClick={() => set({ snapEnabled: !snapEnabled })} active={snapEnabled}><Magnet /></TB>
      <div className="ml-auto flex items-center gap-1.5">
        <Tip label="Keep a named snapshot in version history"><Button size="sm" onClick={onSaveVersion} data-testid="save-version"><History />Save version</Button></Tip>
        <Tip label="Save (Ctrl+S)"><Button size="sm" onClick={onSave} data-testid="save-now"><Save />Save</Button></Tip>
        {right}
      </div>
    </div>
  )
}
