import { useCallback, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronUp, ClipboardPaste, Copy, CopyPlus, Group, Lock, Scissors, SquareDashedMousePointer, Trash2, Ungroup, Replace } from 'lucide-react'
import * as Tabs from '@radix-ui/react-tabs'
import type { BoardMeta } from '@shared/types'
import { useBoard } from '@renderer/stores/boardStore'
import { ContextMenu, type MenuItem } from '@renderer/components/ui/menu'
import { promptDialog } from '@renderer/components/ui/confirm'
import { toast } from '@renderer/components/ui/toast'
import { api } from '@renderer/lib/api'
import { CanvasView, type CanvasHandle } from './CanvasView'
import { Toolbar } from './Toolbar'
import { PropertiesPanel } from './PropertiesPanel'
import { LayersPanel } from './LayersPanel'
import { ElementsPanel } from './ElementsPanel'
import { useAutosave } from './useAutosave'
import { useShortcuts } from './useShortcuts'
import { getDragPayload } from './dragData'
import { editorExtensions } from './extensions'

export function Editor({ board, onBack, readOnly, onBoardChanged }: { board: BoardMeta; onBack: () => void; readOnly: boolean; onBoardChanged: (b: BoardMeta) => void }): React.JSX.Element {
  const canvas = useRef<CanvasHandle>(null)
  const [tab, setTab] = useState('props')
  const snapshot = useCallback(() => canvas.current?.snapshot(480) ?? null, [])
  const { saveNow } = useAutosave(board.id, snapshot, readOnly)
  const ext = editorExtensions

  const actions = useMemo(() => ({
    save: () => { void saveNow().then((ok) => { if (ok) toast.success('Saved') }) },
    fit: () => canvas.current?.fit(),
    pasteExternal: (e: ClipboardEvent) => ext.pasteExternal?.(e, canvas.current) ?? false
  }), [saveNow, ext])
  useShortcuts(actions)

  const b = useBoard()
  const hasSel = b.selection.length > 0
  const single = b.selection.length === 1 ? b.scene.elements.find((e) => e.id === b.selection[0]) : undefined
  const menu: MenuItem[] = [
    { label: 'Cut', icon: <Scissors />, shortcut: 'Ctrl+X', onSelect: b.cut, disabled: !hasSel },
    { label: 'Copy', icon: <Copy />, shortcut: 'Ctrl+C', onSelect: b.copy, disabled: !hasSel },
    { label: 'Paste', icon: <ClipboardPaste />, shortcut: 'Ctrl+V', onSelect: b.paste, disabled: !b.clipboard.length },
    { label: 'Duplicate', icon: <CopyPlus />, shortcut: 'Ctrl+D', onSelect: () => b.duplicate(), disabled: !hasSel },
    ...(single?.kind === 'image' && ext.replaceElement ? [{ label: 'Replace with…', icon: <Replace />, onSelect: () => ext.replaceElement?.(single.id), disabled: single.locked }] : []),
    { label: 'Bring to front', icon: <ArrowUpToLine />, shortcut: 'Ctrl+Shift+]', onSelect: () => b.reorder('front'), disabled: !hasSel, separatorBefore: true },
    { label: 'Bring forward', icon: <ChevronUp />, shortcut: 'Ctrl+]', onSelect: () => b.reorder('forward'), disabled: !hasSel },
    { label: 'Send backward', icon: <ChevronDown />, shortcut: 'Ctrl+[', onSelect: () => b.reorder('backward'), disabled: !hasSel },
    { label: 'Send to back', icon: <ArrowDownToLine />, shortcut: 'Ctrl+Shift+[', onSelect: () => b.reorder('back'), disabled: !hasSel },
    { label: 'Group', icon: <Group />, shortcut: 'Ctrl+G', onSelect: b.group, disabled: b.selection.length < 2, separatorBefore: true },
    { label: 'Ungroup', icon: <Ungroup />, shortcut: 'Ctrl+Shift+G', onSelect: b.ungroup, disabled: !hasSel },
    { label: 'Lock / Unlock', icon: <Lock />, shortcut: 'Ctrl+L', onSelect: () => b.toggleLock(), disabled: !hasSel },
    { label: 'Select all', icon: <SquareDashedMousePointer />, shortcut: 'Ctrl+A', onSelect: b.selectAll, separatorBefore: true },
    { label: 'Delete', icon: <Trash2 />, shortcut: 'Del', onSelect: () => b.remove(), disabled: !hasSel, danger: true }
  ]

  const onDrop = (e: React.DragEvent): void => {
    e.preventDefault()
    const p = canvas.current?.clientToPage(e.clientX, e.clientY) ?? { x: 20, y: 20 }
    const payload = getDragPayload(e)
    if (payload?.kind === 'element') { const el = payload.element; b.add([{ ...el, x: p.x - el.w / 2, y: p.y - el.h / 2 }], `Add ${el.name}`); return }
    void ext.onDrop?.(e, payload, p)
  }

  return (
    <div className="flex h-full flex-col" data-testid="editor">
      <Toolbar board={board} onBack={onBack} onFit={() => canvas.current?.fit()}
        onSave={actions.save}
        onRename={async (name) => onBoardChanged(await api('boards:save', board.id, { name }))}
        onSaveVersion={async () => {
          const label = await promptDialog({ title: 'Save version', initial: `Version ${new Date().toLocaleString()}`, confirmLabel: 'Save version' })
          if (label && (await saveNow({ version: label }))) toast.success('Version saved', label)
        }}
        right={ext.toolbarRight?.(board, canvas)} />
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[300px] shrink-0 flex-col border-r border-line bg-card/60">
          {ext.leftPanel ? ext.leftPanel(canvas) : <div className="min-h-0 flex-1 overflow-y-auto"><ElementsPanel /></div>}
        </aside>
        <ContextMenu items={menu}>
          <main className="min-w-0 flex-1" onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' }} onDrop={onDrop}>
            <CanvasView ref={canvas} />
          </main>
        </ContextMenu>
        <aside className="flex w-[300px] shrink-0 flex-col border-l border-line bg-card/60">
          <Tabs.Root value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
            <Tabs.List className="flex h-10 shrink-0 border-b border-line px-2">
              {[['props', 'Properties'], ['layers', 'Layers']].map(([v, l]) => (
                <Tabs.Trigger key={v} value={v!} data-testid={`tab-${v}`} className="relative px-3 text-[12px] font-semibold text-ink-3 data-[state=active]:text-ink data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:bg-brass">{l}</Tabs.Trigger>
              ))}
            </Tabs.List>
            <Tabs.Content value="props" className="min-h-0 flex-1 overflow-y-auto"><PropertiesPanel /></Tabs.Content>
            <Tabs.Content value="layers" className="min-h-0 flex-1 overflow-y-auto"><LayersPanel /></Tabs.Content>
          </Tabs.Root>
        </aside>
      </div>
    </div>
  )
}
