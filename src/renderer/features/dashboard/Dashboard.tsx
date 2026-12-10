import { useMemo, useState } from 'react'
import { Archive, ArchiveRestore, Copy, FolderInput, FolderOpen, History, MoreHorizontal, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import type { BoardStatus, ProjectFilter, ProjectSummary } from '@shared/types'
import { BOARD_STATUSES, THEMES } from '@shared/types'
import { api, useQuery } from '@renderer/lib/api'
import { importProjectFile } from '@renderer/features/backup/backup'
import { useUi } from '@renderer/stores/uiStore'
import { AppHeader } from '@renderer/app/AppHeader'
import { Button } from '@renderer/components/ui/button'
import { Input, Select } from '@renderer/components/ui/input'
import { ContextMenu, DropdownMenu, type MenuItem } from '@renderer/components/ui/menu'
import { Empty, StatusBadge, Switch } from '@renderer/components/ui/misc'
import { confirmDialog, promptDialog } from '@renderer/components/ui/confirm'
import { toast } from '@renderer/components/ui/toast'
import { ProjectDialog } from '@renderer/features/projects/ProjectDialog'
import { cn, formatDate, timeAgo } from '@renderer/lib/utils'

export function Dashboard(): React.JSX.Element {
  const navigate = useUi((s) => s.navigate)
  const readOnly = useUi((s) => s.info?.readOnly ?? false)
  const [filter, setFilter] = useState<ProjectFilter>({})
  const [creating, setCreating] = useState(false)
  const projects = useQuery(() => api('projects:list', filter), [JSON.stringify(filter)])
  const clients = useQuery(() => api('projects:clients'), [projects.data])
  const history = useQuery(() => api('history:list', 25), [projects.data])
  const activeFilters = useMemo(() => Object.entries(filter).filter(([k, v]) => k !== 'search' && v).length, [filter])

  const refresh = (): void => { projects.reload() }
  const menu = (p: ProjectSummary): MenuItem[] => [
    { label: 'Open', icon: <FolderOpen />, onSelect: () => navigate({ name: 'project', projectId: p.id }) },
    { label: 'Rename…', icon: <Pencil />, disabled: readOnly, onSelect: async () => {
      const name = await promptDialog({ title: 'Rename project', initial: p.name, confirmLabel: 'Rename' })
      if (name) { await api('projects:update', p.id, { name }); refresh() }
    } },
    { label: 'Duplicate', icon: <Copy />, disabled: readOnly, onSelect: async () => { await api('projects:duplicate', p.id); toast.success('Project duplicated'); refresh() } },
    { label: p.archived ? 'Unarchive' : 'Archive', icon: p.archived ? <ArchiveRestore /> : <Archive />, disabled: readOnly, onSelect: async () => { await api('projects:archive', p.id, !p.archived); refresh() } },
    { label: 'Move to Trash', icon: <Trash2 />, danger: true, separatorBefore: true, disabled: readOnly, onSelect: async () => {
      if (await confirmDialog({ title: `Move “${p.name}” to Trash?`, body: 'You can restore it from Trash for 30 days.', confirmLabel: 'Move to Trash', danger: true })) {
        await api('trash:move', 'project', p.id); toast.info('Moved to Trash', p.name); refresh()
      }
    } }
  ]

  return (
    <div className="flex h-full flex-col">
      <AppHeader />
      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto px-10 py-8">
          <div className="mb-7 flex items-end justify-between gap-6">
            <div>
              <div className="eyebrow">Studio</div>
              <h1 className="font-display text-[44px] font-semibold leading-none tracking-tight">Projects</h1>
            </div>
            <div className="flex gap-2">
              <Button size="lg" variant="ghost" data-testid="import-project" disabled={readOnly} onClick={() => void importProjectFile()}><FolderInput />Import project…</Button>
              <Button variant="primary" size="lg" data-testid="new-project" disabled={readOnly} onClick={() => setCreating(true)}><Plus />New project</Button>
            </div>
          </div>

          <div className="mb-6 flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
              <Input data-testid="project-search" className="pl-9" placeholder="Search projects, clients, codes…" value={filter.search ?? ''} onChange={(e) => setFilter({ ...filter, search: e.target.value })} />
            </div>
            <Select className="w-36" value={filter.client ?? ''} onChange={(e) => setFilter({ ...filter, client: e.target.value || undefined })} aria-label="Client">
              <option value="">All clients</option>{clients.data?.map((c) => <option key={c}>{c}</option>)}
            </Select>
            <Select className="w-32" value={filter.style ?? ''} onChange={(e) => setFilter({ ...filter, style: e.target.value || undefined })} aria-label="Style">
              <option value="">All styles</option>{THEMES.map((t) => <option key={t}>{t}</option>)}
            </Select>
            <Select className="w-32" value={filter.status ?? ''} onChange={(e) => setFilter({ ...filter, status: (e.target.value || undefined) as BoardStatus | undefined })} aria-label="Status">
              <option value="">Any status</option>{BOARD_STATUSES.map((t) => <option key={t}>{t}</option>)}
            </Select>
            <Input type="date" className="w-[132px] px-2" aria-label="From date" value={filter.dateFrom ?? ''} onChange={(e) => setFilter({ ...filter, dateFrom: e.target.value || undefined })} />
            <span className="text-ink-3">–</span>
            <Input type="date" className="w-[132px] px-2" aria-label="To date" value={filter.dateTo ?? ''} onChange={(e) => setFilter({ ...filter, dateTo: e.target.value || undefined })} />
            {activeFilters > 0 && <Button variant="ghost" size="sm" onClick={() => setFilter({ search: filter.search })}><X />Clear</Button>}
            <div className="ml-auto"><Switch checked={!!filter.includeArchived} onChange={(v) => setFilter({ ...filter, includeArchived: v })} label="Show archived" /></div>
          </div>

          {projects.data && projects.data.length === 0 ? (
            <Empty icon={<FolderOpen />} title={filter.search || activeFilters ? 'No matching projects' : 'Begin your first project'}>
              {filter.search || activeFilters ? 'Try a different search or clear the filters.' : 'Create a project, add its spaces, and start composing moodboards.'}
            </Empty>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-6" data-testid="project-grid">
              {projects.data?.map((p) => (
                <ContextMenu key={p.id} items={menu(p)}>
                  <article data-testid="project-card" onDoubleClick={() => navigate({ name: 'project', projectId: p.id })}
                    className={cn('group cursor-pointer overflow-hidden rounded-xl border border-line bg-card shadow-card transition hover:-translate-y-0.5 hover:shadow-pop', p.archived && 'opacity-60')}
                    onClick={() => navigate({ name: 'project', projectId: p.id })}>
                    <div className="relative aspect-[4/3] overflow-hidden bg-paper-2">
                      {p.coverThumb ? <img src={p.coverThumb} alt="" className="size-full object-cover object-top transition duration-500 group-hover:scale-[1.03]" />
                        : <CoverPlaceholder name={p.name} style={p.style} />}
                      <div className="absolute right-2 top-2 opacity-0 transition group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu items={menu(p)} trigger={<Button size="iconSm" className="bg-card/90" aria-label="Project actions" data-testid="project-menu"><MoreHorizontal /></Button>} />
                      </div>
                      {p.topStatus && <StatusBadge status={p.topStatus} className="absolute left-2 top-2 bg-card/90" />}
                    </div>
                    <div className="p-4">
                      <h3 className="truncate font-display text-[21px] font-semibold leading-tight" title={p.name}>{p.name}</h3>
                      <div className="mt-0.5 truncate text-ink-2">{[p.client, p.location].filter(Boolean).join(' · ') || '—'}</div>
                      <div className="mt-3 flex items-center gap-3 text-[11.5px] text-ink-3">
                        <span>{p.spaceCount} space{p.spaceCount === 1 ? '' : 's'}</span><span>·</span>
                        <span>{p.boardCount} board{p.boardCount === 1 ? '' : 's'}</span>
                        <span className="ml-auto">{p.code || formatDate(p.date)}</span>
                      </div>
                    </div>
                  </article>
                </ContextMenu>
              ))}
            </div>
          )}
        </main>

        <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-line bg-card/40 px-5 py-8 xl:block">
          <div className="eyebrow mb-3 flex items-center gap-1.5"><History className="size-3.5" />Recent activity</div>
          <ol className="space-y-3" data-testid="recent-history">
            {history.data?.length === 0 && <li className="text-ink-3">Nothing yet.</li>}
            {history.data?.map((h) => (
              <li key={h.id} className="border-l-2 border-brass-soft pl-3">
                <div className="truncate font-medium" title={h.label}>{h.label}</div>
                <div className="text-[11.5px] text-ink-3">{h.entityType} {h.action} · {timeAgo(h.at)}</div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
      <ProjectDialog open={creating} onOpenChange={setCreating} onSubmit={async (v) => {
        const p = await api('projects:create', v); toast.success('Project created', p.name); navigate({ name: 'project', projectId: p.id })
      }} />
    </div>
  )
}

/** Elegant typographic cover when a project has no thumbnail yet. */
export function CoverPlaceholder({ name, style }: { name: string; style: string }): React.JSX.Element {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase()
  return (
    <div className="flex size-full flex-col items-center justify-center gap-2 bg-[radial-gradient(circle_at_30%_20%,var(--color-brass-soft),transparent_60%)]">
      <svg viewBox="0 0 100 60" className="w-24 text-brass/70" aria-hidden><path d="M10 58V30a40 40 0 0 1 80 0v28" fill="none" stroke="currentColor" strokeWidth="0.8" /><path d="M25 58V32a25 25 0 0 1 50 0v26" fill="none" stroke="currentColor" strokeWidth="0.8" /></svg>
      <div className="font-display text-4xl font-semibold text-ink/80">{initials}</div>
      {style && <div className="eyebrow">{style}</div>}
    </div>
  )
}
