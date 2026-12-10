import { useMemo, useState } from 'react'
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, ChevronRight, Eye, EyeOff, GripVertical, Image as ImageIcon, Lock, Palette, Shapes, Type, Sparkles, Unlock } from 'lucide-react'
import type { BoardElement, Segment } from '@shared/scene'
import { SEGMENT_LABEL } from '@shared/scene'
import { useBoard } from '@renderer/stores/boardStore'
import { cn } from '@renderer/lib/utils'

const KIND_ICON: Record<BoardElement['kind'], React.ReactNode> = { image: <ImageIcon />, text: <Type />, shape: <Shapes />, swatch: <Palette />, ornament: <Sparkles /> }

/** Layer groups exactly as they will appear as PSD folders / PPTX groups: one per segment, ordered by top-most element. */
export function layerGroups(elements: BoardElement[]): { segment: Segment; items: BoardElement[] }[] {
  const map = new Map<Segment, { top: number; items: BoardElement[] }>()
  elements.forEach((e, i) => { const g = map.get(e.segment) ?? { top: -1, items: [] }; g.top = Math.max(g.top, i); g.items.push(e); map.set(e.segment, g) })
  return [...map.entries()].sort((a, b) => b[1].top - a[1].top).map(([segment, g]) => ({ segment, items: [...g.items].reverse() }))
}

function LayerRow({ el, selected }: { el: BoardElement; selected: boolean }): React.JSX.Element {
  const { select, toggleHidden, toggleLock, update } = useBoard()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: el.id })
  const [editing, setEditing] = useState(false)
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} data-testid="layer-row"
      className={cn('group flex h-8 items-center gap-1.5 rounded-md pl-1 pr-1.5 text-[12px] hover:bg-paper-2 [&_svg]:size-3.5', selected && 'bg-brass-soft hover:bg-brass-soft', isDragging && 'z-10 opacity-70 shadow-pop', el.hidden && 'opacity-50')}
      onClick={(e) => select([el.id], e.shiftKey || e.ctrlKey)}>
      <span {...attributes} {...listeners} className="cursor-grab text-ink-3 opacity-0 group-hover:opacity-100" aria-label="Reorder"><GripVertical /></span>
      <span className="text-ink-3">{KIND_ICON[el.kind]}</span>
      {editing ? (
        <input autoFocus defaultValue={el.name} className="h-6 min-w-0 flex-1 rounded border border-brass bg-card px-1 outline-none"
          onBlur={(e) => { update(el.id, { name: e.target.value || el.name }); setEditing(false) }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(false) }} />
      ) : <span className="min-w-0 flex-1 truncate" title={el.name} onDoubleClick={() => setEditing(true)}>{el.name}</span>}
      <button className={cn('text-ink-3 hover:text-ink', !el.locked && 'opacity-0 group-hover:opacity-100')} aria-label={el.locked ? 'Unlock' : 'Lock'} onClick={(e) => { e.stopPropagation(); toggleLock([el.id]) }}>{el.locked ? <Lock /> : <Unlock />}</button>
      <button className={cn('text-ink-3 hover:text-ink', !el.hidden && 'opacity-0 group-hover:opacity-100')} aria-label={el.hidden ? 'Show' : 'Hide'} data-testid="layer-visibility" onClick={(e) => { e.stopPropagation(); toggleHidden(el.id) }}>{el.hidden ? <EyeOff /> : <Eye />}</button>
    </li>
  )
}

export function LayersPanel(): React.JSX.Element {
  const elements = useBoard((s) => s.scene.elements)
  const selection = useBoard((s) => s.selection)
  const moveTo = useBoard((s) => s.moveTo)
  const groups = useMemo(() => layerGroups(elements), [elements])
  const [collapsed, setCollapsed] = useState<Set<Segment>>(new Set())
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const onDragEnd = (e: DragEndEvent): void => {
    if (!e.over || e.active.id === e.over.id) return
    const target = elements.findIndex((x) => x.id === e.over!.id)
    if (target >= 0) moveTo(String(e.active.id), target)
  }
  if (!elements.length) return <div className="px-4 py-8 text-center text-[12px] text-ink-3">No layers yet.</div>
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <div className="px-2 py-2" data-testid="layers-panel">
        {groups.map((g) => (
          <div key={g.segment} className="mb-1">
            <button className="flex w-full items-center gap-1 px-1 py-1 text-left [&_svg]:size-3.5" onClick={() => setCollapsed((c) => { const n = new Set(c); if (n.has(g.segment)) n.delete(g.segment); else n.add(g.segment); return n })}>
              {collapsed.has(g.segment) ? <ChevronRight className="text-ink-3" /> : <ChevronDown className="text-ink-3" />}
              <span className="eyebrow" data-testid="layer-group">{SEGMENT_LABEL[g.segment]}</span><span className="ml-auto text-[10.5px] text-ink-3">{g.items.length}</span>
            </button>
            {!collapsed.has(g.segment) && (
              <SortableContext items={g.items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <ul className="space-y-px pl-3">{g.items.map((el) => <LayerRow key={el.id} el={el} selected={selection.includes(el.id)} />)}</ul>
              </SortableContext>
            )}
          </div>
        ))}
      </div>
    </DndContext>
  )
}
