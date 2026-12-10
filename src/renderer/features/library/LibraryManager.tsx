import { useState } from 'react'
import { FolderTree, Grid3x3, List, Plus, Search, Star, Trash2 } from 'lucide-react'
import type { Asset } from '@shared/library'
import type { Segment } from '@shared/scene'
import { LIBRARY, categoryLabel } from '@shared/taxonomy'
import { THEMES } from '@shared/types'
import { api } from '@renderer/lib/api'
import { AppHeader } from '@renderer/app/AppHeader'
import { Button } from '@renderer/components/ui/button'
import { Input, Select } from '@renderer/components/ui/input'
import { Switch } from '@renderer/components/ui/misc'
import { cn, formatDate } from '@renderer/lib/utils'
import { AssetGrid, AssetThumb, useAssetQuery } from './AssetGrid'
import { AssetEditor } from './AssetEditor'
import { FolderImportDialog } from './FolderImportDialog'
import { importPaths, importDataTransfer } from './importer'
import { useLibraryEvents } from './libraryEvents'
import { libraryManagerExtras } from './managerExtras'
import { deleteAssets } from './libraryDelete'
import { RecentImports } from './RecentImports'

export function LibraryManager(): React.JSX.Element {
  const [segment, setSegment] = useState<Segment | ''>('')
  const [category, setCategory] = useState('')
  const [style, setStyle] = useState('')
  const [search, setSearch] = useState('')
  const [fav, setFav] = useState(false)
  const [hidePh, setHidePh] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [selected, setSelected] = useState<Asset | null>(null)
  const [picked, setPicked] = useState<Map<string, Asset>>(new Map())
  const pick = (a: Asset, additive: boolean): void => {
    if (!additive) { setSelected(a); setPicked(new Map([[a.id, a]])); return }
    const m = new Map(picked); if (selected && !m.size) m.set(selected.id, selected)
    if (m.has(a.id)) m.delete(a.id); else m.set(a.id, a)
    setPicked(m); setSelected(m.size === 1 ? [...m.values()][0]! : null)
  }
  const [folderOpen, setFolderOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const q = useAssetQuery({ segment: segment || undefined, category: category || undefined, style: style || undefined, search: search || undefined, favoritesOnly: fav, hidePlaceholders: hidePh, includeHidden: showHidden }, 200)
  const seg = LIBRARY.find((s) => s.segment === segment)
  const importTarget = { segment: (segment || 'inspiration') as Segment, category: category || seg?.categories[0]?.key || 'hero' }

  return (
    <div className="flex h-full flex-col" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
      onDrop={(e) => { e.preventDefault(); setBusy('Importing…'); void importDataTransfer(e.dataTransfer, importTarget).finally(() => setBusy(null)) }}>
      <AppHeader />
      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto px-8 py-6" data-testid="library-manager">
          <div className="mb-5 flex items-end gap-4">
            <div><div className="eyebrow">Asset library</div><h1 className="font-display text-[40px] font-semibold leading-none">Library</h1></div>
            <div className="ml-auto flex gap-2">
              {libraryManagerExtras.headerButtons?.()}
              <Button onClick={() => setFolderOpen(true)} data-testid="lib-import-folder"><FolderTree />Import folder tree…</Button>
              <Button variant="primary" data-testid="lib-import" onClick={async () => { const p = await api('dialog:openImages', true); if (p.length) { setBusy('Importing…'); await importPaths(p, importTarget, (d, t) => setBusy(`Importing ${d}/${t}…`)); setBusy(null) } }}><Plus />Import images</Button>
            </div>
          </div>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <div className="relative w-72"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
              <Input data-testid="lib-search" className="pl-9" placeholder="Search name, code, supplier, tag…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            <Select className="w-40" value={segment} data-testid="lib-segment" onChange={(e) => { setSegment(e.target.value as Segment | ''); setCategory('') }}><option value="">All segments</option>{LIBRARY.map((s) => <option key={s.segment} value={s.segment}>{s.label}</option>)}</Select>
            <Select className="w-44" value={category} disabled={!seg} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{seg?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select>
            <Select className="w-36" value={style} onChange={(e) => setStyle(e.target.value)}><option value="">All styles</option>{THEMES.map((t) => <option key={t}>{t}</option>)}</Select>
            <Button size="sm" variant={fav ? 'brass' : 'outline'} onClick={() => setFav(!fav)}><Star />Favourites</Button>
            <Button size="sm" variant="outline" data-testid="lib-select-all" onClick={() => { setPicked(new Map(q.items.map((a) => [a.id, a]))); setSelected(null) }}>Select all shown</Button>
            <div className="ml-auto flex items-center gap-4">
              <Switch checked={hidePh} onChange={setHidePh} label="Hide samples" />
              <Switch checked={showHidden} onChange={setShowHidden} label="Show hidden" />
              <div className="flex rounded-md border border-line p-0.5">
                <button aria-label="Grid view" onClick={() => setView('grid')} className={cn('rounded p-1.5', view === 'grid' && 'bg-paper-2')}><Grid3x3 className="size-4" /></button>
                <button aria-label="List view" data-testid="lib-list-view" onClick={() => setView('list')} className={cn('rounded p-1.5', view === 'list' && 'bg-paper-2')}><List className="size-4" /></button>
              </div>
            </div>
          </div>
          <div className="mb-3 text-[12px] text-ink-3" data-testid="lib-total">{q.total} items{busy ? <span className="ml-3 font-semibold text-brass">{busy}</span> : null}</div>
          {view === 'grid' ? (
            <AssetGrid items={q.items} testId="lib-tile" selected={new Set(picked.size > 1 ? picked.keys() : selected ? [selected.id] : [])} onSelect={pick}
              onToggleFav={(a) => void api('assets:update', a.id, { favorite: !a.favorite }).then(() => useLibraryEvents.getState().bump())}
              onDelete={(a) => void deleteAssets([a]).then((ok) => { if (ok && selected?.id === a.id) setSelected(null) })} />
          ) : (
            <table className="w-full overflow-hidden rounded-xl border border-line bg-card text-[12px]">
              <thead className="eyebrow border-b border-line text-left"><tr><th className="w-14 p-2" /><th>Name</th><th>Category</th><th>Code</th><th>Supplier</th><th>Style</th><th>Added</th></tr></thead>
              <tbody>{q.items.map((a) => (
                <tr key={a.id} data-testid="lib-row" onClick={(e) => pick(a, e.ctrlKey || e.shiftKey)} className={cn('cursor-pointer border-b border-line last:border-0 hover:bg-paper-2', (picked.size > 1 ? picked.has(a.id) : selected?.id === a.id) && 'bg-brass-soft')}>
                  <td className="p-1.5"><AssetThumb a={a} className="checker size-10 rounded" /></td><td className="max-w-64 truncate font-medium">{a.name}</td>
                  <td className="text-ink-2">{categoryLabel(a.segment, a.category, a.subcategory)}</td><td>{a.code}</td><td>{a.supplier}</td><td>{a.style}</td><td className="text-ink-3">{formatDate(a.createdAt)}</td>
                </tr>))}</tbody>
            </table>
          )}
          {q.items.length < q.total && <div className="mt-4 text-center"><Button onClick={q.more}>Show more</Button></div>}
        </main>
        <aside className="w-80 shrink-0 overflow-y-auto border-l border-line bg-card/50">
          {picked.size > 1 ? (
            <div className="space-y-3 p-4" data-testid="lib-multi">
              <div className="font-display text-2xl">{picked.size} items selected</div>
              <Button variant="danger" className="w-full" data-testid="lib-delete-selected" onClick={() => void deleteAssets([...picked.values()]).then((ok) => { if (ok) { setPicked(new Map()); setSelected(null) } })}><Trash2 />Delete {picked.size} items</Button>
              <Button variant="ghost" className="w-full" onClick={() => { setPicked(new Map()); setSelected(null) }}>Clear selection</Button>
            </div>
          ) : selected ? <AssetEditor key={selected.id} asset={selected} onDeleted={() => { setSelected(null); setPicked(new Map()) }} /> : <RecentImports />}
        </aside>
      </div>
      <FolderImportDialog open={folderOpen} onOpenChange={setFolderOpen} />
    </div>
  )
}
