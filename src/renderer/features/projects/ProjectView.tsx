import { useEffect, useState } from 'react'
import { ArrowLeft, Copy, History, LayoutTemplate, MoreHorizontal, Pencil, Plus, Presentation, Trash2, FileDown } from 'lucide-react'
import type { BoardMeta, BoardStatus, Space } from '@shared/types'
import { BOARD_STATUSES } from '@shared/types'
import type { Orientation } from '@shared/units'
import { api, useQuery } from '@renderer/lib/api'
import { useUi } from '@renderer/stores/uiStore'
import { AppHeader } from '@renderer/app/AppHeader'
import { Button } from '@renderer/components/ui/button'
import { Select } from '@renderer/components/ui/input'
import { ContextMenu, DropdownMenu, type MenuItem } from '@renderer/components/ui/menu'
import { Empty } from '@renderer/components/ui/misc'
import { confirmDialog, promptDialog } from '@renderer/components/ui/confirm'
import { toast } from '@renderer/components/ui/toast'
import { ProjectDialog } from './ProjectDialog'
import { SpaceDialog } from './SpaceDialog'
import { VersionsDialog } from './VersionsDialog'
import { cn, formatDate, timeAgo } from '@renderer/lib/utils'
import { projectActions } from './projectActions'

export function ProjectView({ projectId }: { projectId: string }): React.JSX.Element {
  const { navigate, route } = useUi()
  const readOnly = useUi((s) => s.info?.readOnly ?? false)
  const project = useQuery(() => api('projects:get', projectId), [projectId])
  const spaces = useQuery(() => api('spaces:list', projectId), [projectId])
  const [spaceId, setSpaceId] = useState<string | null>(route.name === 'project' ? route.spaceId ?? null : null)
  const boards = useQuery(() => (spaceId ? api('boards:list', spaceId) : Promise.resolve([] as BoardMeta[])), [spaceId])
  const [editing, setEditing] = useState(false)
  const [addingSpace, setAddingSpace] = useState(false)
  const [versionsOf, setVersionsOf] = useState<BoardMeta | null>(null)

  useEffect(() => { if (!spaceId && spaces.data?.[0]) setSpaceId(spaces.data[0].id) }, [spaces.data, spaceId])

  const p = project.data
  if (project.data === null) return <div className="p-10">Project not found. <Button variant="link" onClick={() => navigate({ name: 'dashboard' })}>Back</Button></div>

  const openBoard = (b: BoardMeta): void => navigate({ name: 'editor', boardId: b.id, projectId })
  const newBoard = async (orientation: Orientation): Promise<void> => {
    if (!spaceId) return
    const space = spaces.data?.find((s) => s.id === spaceId)
    const n = (boards.data?.length ?? 0) + 1
    const b = await api('boards:create', { spaceId, name: `${space?.name ?? 'Moodboard'} — v${n}`, orientation, theme: p?.style ?? '' })
    openBoard(b)
  }
  const boardMenu = (b: BoardMeta): MenuItem[] => [
    { label: 'Open', icon: <Pencil />, onSelect: () => openBoard(b) },
    { label: 'Rename…', icon: <Pencil />, disabled: readOnly, onSelect: async () => {
      const name = await promptDialog({ title: 'Rename moodboard', initial: b.name, confirmLabel: 'Rename' }); if (name) { await api('boards:save', b.id, { name }); boards.reload() }
    } },
    { label: 'Duplicate as new version', icon: <Copy />, disabled: readOnly, onSelect: async () => { await api('boards:duplicate', b.id); boards.reload(); toast.success('New version created') } },
    { label: 'Version history…', icon: <History />, onSelect: () => setVersionsOf(b) },
    { label: 'Move to Trash', icon: <Trash2 />, danger: true, separatorBefore: true, disabled: readOnly, onSelect: async () => {
      if (await confirmDialog({ title: `Move “${b.name}” to Trash?`, body: 'Restorable for 30 days.', confirmLabel: 'Move to Trash', danger: true })) { await api('trash:move', 'board', b.id); boards.reload() }
    } }
  ]
  const spaceMenu = (s: Space): MenuItem[] => [
    { label: 'Rename…', icon: <Pencil />, disabled: readOnly, onSelect: async () => { const name = await promptDialog({ title: 'Rename space', initial: s.name }); if (name) { await api('spaces:update', s.id, { name }); spaces.reload() } } },
    { label: 'Move to Trash', icon: <Trash2 />, danger: true, disabled: readOnly, onSelect: async () => {
      if (await confirmDialog({ title: `Move “${s.name}” to Trash?`, body: 'Its moodboards go with it. Restorable for 30 days.', confirmLabel: 'Move to Trash', danger: true })) {
        await api('trash:move', 'space', s.id); if (spaceId === s.id) setSpaceId(null); spaces.reload()
      }
    } }
  ]

  return (
    <div className="flex h-full flex-col">
      <AppHeader>
        {p && projectActions(p.id, navigate)}
      </AppHeader>
      <div className="border-b border-line bg-card/40 px-10 py-6">
        <button onClick={() => navigate({ name: 'dashboard' })} className="mb-3 flex items-center gap-1 text-[12px] text-ink-3 hover:text-ink"><ArrowLeft className="size-3.5" />All projects</button>
        <div className="flex items-end gap-6">
          <div className="min-w-0">
            <div className="eyebrow">{[p?.code, p?.style].filter(Boolean).join(' · ') || 'Project'}</div>
            <h1 className="truncate font-display text-[40px] font-semibold leading-tight" data-testid="project-title" title={p?.name}>{p?.name}</h1>
            <div className="text-ink-2">{[p?.client, p?.location, p?.date && formatDate(p.date)].filter(Boolean).join(' · ')}</div>
          </div>
          <div className="ml-auto flex gap-2">
            <Button disabled={readOnly} onClick={() => setEditing(true)}><Pencil />Edit details</Button>
            <Button data-testid="present-project" onClick={() => navigate({ name: 'present', projectId })}><Presentation />Present</Button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className="w-64 shrink-0 overflow-y-auto border-r border-line px-3 py-5">
          <div className="mb-2 flex items-center justify-between px-2"><span className="eyebrow">Spaces</span>
            <Button size="iconSm" variant="ghost" disabled={readOnly} data-testid="add-space" aria-label="Add space" onClick={() => setAddingSpace(true)}><Plus /></Button></div>
          <ul className="space-y-0.5" data-testid="space-list">
            {spaces.data?.map((s) => (
              <ContextMenu key={s.id} items={spaceMenu(s)}>
                <li onClick={() => setSpaceId(s.id)} data-testid="space-item"
                  className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 hover:bg-paper-2', spaceId === s.id && 'bg-paper-2 font-semibold')}>
                  <span className={cn('size-1.5 rounded-full bg-line', spaceId === s.id && 'bg-brass')} />
                  <span className="min-w-0 flex-1 truncate" title={s.name}>{s.name}</span>
                  <span className="text-[10.5px] text-ink-3">{s.roomType === 'Custom' ? s.customType : s.roomType !== s.name ? s.roomType : ''}</span>
                </li>
              </ContextMenu>
            ))}
          </ul>
          {spaces.data?.length === 0 && <Button className="mt-2 w-full" variant="brass" disabled={readOnly} onClick={() => setAddingSpace(true)}><Plus />Add first space</Button>}
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto px-10 py-6">
          {!spaceId ? <Empty icon={<LayoutTemplate />} title="Add a space">Spaces are rooms (Living, Master Bed…) or the whole apartment. Each holds its moodboard versions.</Empty> : (
            <>
              <div className="mb-5 flex items-center gap-2">
                <h2 className="font-display text-2xl font-semibold">{spaces.data?.find((s) => s.id === spaceId)?.name}</h2>
                <span className="text-ink-3">· {boards.data?.length ?? 0} moodboard{boards.data?.length === 1 ? '' : 's'}</span>
                <div className="ml-auto flex gap-2">
                  <Button variant="primary" data-testid="new-board" disabled={readOnly} onClick={() => void newBoard('portrait')}><Plus />New moodboard</Button>
                  <Button disabled={readOnly} onClick={() => void newBoard('landscape')}>Landscape</Button>
                </div>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-6" data-testid="board-grid">
                {boards.data?.map((b) => (
                  <ContextMenu key={b.id} items={boardMenu(b)}>
                    <article data-testid="board-card" className="group cursor-pointer" onClick={() => openBoard(b)}>
                      <div className={cn('relative overflow-hidden rounded-lg border border-line bg-card shadow-card transition group-hover:shadow-pop', b.orientation === 'portrait' ? 'aspect-[297/420]' : 'aspect-[420/297]')}>
                        {b.thumb ? <img src={b.thumb} alt="" className="size-full object-cover" /> : <div className="grid size-full place-items-center font-display text-lg text-ink-3">Blank A3</div>}
                        <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu items={boardMenu(b)} trigger={<Button size="iconSm" className="bg-card/90" aria-label="Board actions"><MoreHorizontal /></Button>} />
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold" title={b.name}>{b.name}</div>
                          <div className="text-[11px] text-ink-3">Edited {timeAgo(b.updatedAt)}</div>
                        </div>
                        <div onClick={(e) => e.stopPropagation()}>
                          <Select aria-label="Status" disabled={readOnly} value={b.status} className="h-7 w-[112px] text-[11px]" data-testid="board-status"
                            onChange={async (e) => { await api('boards:save', b.id, { status: e.target.value as BoardStatus }); boards.reload() }}>
                            {BOARD_STATUSES.map((s) => <option key={s}>{s}</option>)}
                          </Select>
                        </div>
                      </div>
                    </article>
                  </ContextMenu>
                ))}
              </div>
              {boards.data?.length === 0 && <Empty icon={<FileDown />} title="No moodboards yet">Start with a blank A3 board or pick a template inside the editor.</Empty>}
            </>
          )}
        </main>
      </div>

      <ProjectDialog open={editing} onOpenChange={setEditing} initial={p} onSubmit={async (v) => { await api('projects:update', projectId, v); project.reload() }} />
      <SpaceDialog open={addingSpace} onOpenChange={setAddingSpace} onSubmit={async (v) => {
        const s = await api('spaces:create', { projectId, ...v }); spaces.reload(); setSpaceId(s.id)
      }} />
      <VersionsDialog board={versionsOf} onClose={() => setVersionsOf(null)} onRestored={() => boards.reload()} />
    </div>
  )
}
