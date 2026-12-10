import { useEffect, useMemo, useState } from 'react'
import { Clock, FolderPlus, Plus, Search, Star, Upload, X } from 'lucide-react'
import type { Asset, ImportTarget } from '@shared/library'
import type { Segment } from '@shared/scene'
import { findSegment } from '@shared/taxonomy'
import { api } from '@renderer/lib/api'
import { Button } from '@renderer/components/ui/button'
import { Input, Select } from '@renderer/components/ui/input'
import { Switch, Tip } from '@renderer/components/ui/misc'
import { useImportPrefs } from '@renderer/lib/bgRemoveClient'
import { cn } from '@renderer/lib/utils'
import { AssetGrid, useAssetQuery } from './AssetGrid'
import { importDataTransfer, importPaths, importBlobs } from './importer'
import { useLibraryEvents } from './libraryEvents'
import { deleteAssets } from './libraryDelete'
import { RecentImports } from './RecentImports'
import { create } from 'zustand'

/** `replaceId`: the pop-up swaps the item this board element shows instead of adding a new one. */
export interface PickerTarget { segment: Segment; category?: string; replaceId?: string; replaceName?: string }
export const usePicker = create<{ target: PickerTarget | null; open: (t: PickerTarget) => void; close: () => void }>((set) => ({
  target: null, open: (target) => set({ target }), close: () => set({ target: null })
}))

/**
 * Floating, non-modal picker next to the sidebar: search, filters, favourites, recently used, + Import,
 * Explorer drag-drop and Ctrl+V paste. Click to add, or drag onto the canvas.
 */
export function AssetPicker({ onPick, onReplace }: { onPick: (assets: Asset[]) => void; onReplace?: (elementId: string, a: Asset) => void }): React.JSX.Element | null {
  const { target, close } = usePicker()
  const removeBg = useImportPrefs((s) => s.removeBg)
  const setRemoveBg = useImportPrefs((s) => s.set)
  const seg = target ? findSegment(target.segment) : undefined
  const [category, setCategory] = useState('')
  const [sub, setSub] = useState('')
  const [facets, setFacets] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [mode, setMode] = useState<'all' | 'fav' | 'recent'>('all')
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [importsOpen, setImportsOpen] = useState(false)

  useEffect(() => { setCategory(target?.category ?? ''); setSub(''); setFacets({}); setSearch(''); setMode('all'); setImportsOpen(false) }, [target?.segment, target?.category, target?.replaceId])
  const cat = seg?.categories.find((c) => c.key === category)
  const style = facets.style
  const attrs = useMemo(() => Object.fromEntries(Object.entries(facets).filter(([k, v]) => k !== 'style' && v)), [facets])
  const q = useAssetQuery({ segment: target?.segment, category: category || undefined, subcategory: sub || undefined, style: style || undefined, attrs, search: search || undefined, favoritesOnly: mode === 'fav', recentOnly: mode === 'recent' })
  const importTarget: ImportTarget = { segment: target?.segment ?? 'inspiration', category: category || seg?.categories[0]?.key || '', subcategory: sub, style: style ?? '', attrs }

  // Ctrl+V while the picker is open → import into the current category
  useEffect(() => {
    if (!target) return
    const onPaste = (e: ClipboardEvent): void => {
      const files = [...(e.clipboardData?.items ?? [])].filter((i) => i.kind === 'file' && i.type.startsWith('image/')).map((i) => i.getAsFile()).filter((f): f is File => !!f)
      if (!files.length) return
      e.preventDefault(); e.stopImmediatePropagation()
      setBusy('Importing pasted image…')
      void importBlobs(files, importTarget).finally(() => setBusy(null))
    }
    window.addEventListener('paste', onPaste, true)
    return () => window.removeEventListener('paste', onPaste, true)
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape' && target) { if (importsOpen) setImportsOpen(false); else close() } }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [target, close, importsOpen])

  if (!target || !seg) return null
  const run = async (label: string, f: () => Promise<unknown>): Promise<void> => { setBusy(label); try { await f() } finally { setBusy(null) } }
  const importFiles = (): Promise<void> => run('Importing…', async () => { const paths = await api('dialog:openImages', true); if (paths.length) await importPaths(paths, importTarget, (d, t) => setBusy(`Importing ${d}/${t}…`)) })
  const importFolder = (): Promise<void> => run('Importing folder…', async () => { const dir = await api('dialog:openFolder'); if (dir) await importPaths([dir], importTarget, (d, t) => setBusy(`Importing ${d}/${t}…`)) })

  return (
    <div data-testid="asset-picker" className="animate-in fixed bottom-4 left-[308px] top-[60px] z-40 flex w-[min(620px,calc(100vw-640px))] flex-col overflow-hidden rounded-xl border border-line bg-card shadow-pop"
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(true) } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false) }}
      onDrop={(e) => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); setDragOver(false); void run('Importing…', () => importDataTransfer(e.dataTransfer, importTarget)) }}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Library</div>
          <div className="font-display text-2xl font-semibold leading-tight">{seg.label}{cat ? <span className="text-ink-3"> · {cat.label}</span> : null}</div>
        </div>
        <Tip label="Import images (PNG, JPG, WEBP, SVG) — or drag files here, or paste with Ctrl+V"><Button variant="brass" size="sm" data-testid="picker-import" onClick={() => void importFiles()}><Plus />Import</Button></Tip>
        <Tip label="Import a whole folder into this category"><Button size="sm" onClick={() => void importFolder()} data-testid="picker-import-folder"><FolderPlus />Folder</Button></Tip>
        <Tip label="When importing JPG product photos, make a plain white/grey backdrop transparent (offline)"><span><Switch checked={removeBg} onChange={setRemoveBg} label="Remove bg" /></span></Tip>
        <Button size="iconSm" variant="ghost" aria-label="Close" onClick={close}><X /></Button>
      </div>
      {target.replaceId && (
        <div className="flex items-center gap-2 border-b border-line bg-brass-soft px-4 py-2 text-[12px]" data-testid="picker-replace-banner">
          <span>Choose an item to <b>replace “{target.replaceName}”</b> — it keeps its place, size and label.</span>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => usePicker.getState().open({ segment: target.segment, category: target.category })}>Add instead</Button>
        </div>
      )}
      {seg.categories.length > 1 && (
        <div className="flex flex-wrap gap-1 border-b border-line px-3 py-2" data-testid="picker-categories">
          <Chip active={!category} onClick={() => { setCategory(''); setSub('') }}>All</Chip>
          {seg.categories.map((c) => <Chip key={c.key} active={category === c.key} onClick={() => { setCategory(c.key); setSub(''); setFacets({}) }}>{c.label}</Chip>)}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <div className="relative min-w-40 flex-1"><Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-3" />
          <Input data-testid="picker-search" className="h-8 pl-8" placeholder="Search name, code, supplier, tag…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        {cat && cat.subs.length > 0 && <Select className="h-8 w-40 text-[12px]" value={sub} onChange={(e) => setSub(e.target.value)} aria-label="Sub-category"><option value="">All {cat.label.toLowerCase()}</option>{cat.subs.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select>}
        {cat?.facets.map((f) => (
          <Select key={f.key} className="h-8 w-36 text-[12px]" value={facets[f.key] ?? ''} aria-label={f.label} onChange={(e) => setFacets({ ...facets, [f.key]: e.target.value })}>
            <option value="">{f.label}: any</option>{f.values.map((v) => <option key={v}>{v}</option>)}
          </Select>
        ))}
        <div className="flex rounded-md border border-line p-0.5 [&_svg]:size-3.5">
          <Chip active={mode === 'all'} onClick={() => setMode('all')}>All</Chip>
          <Chip active={mode === 'fav'} onClick={() => setMode('fav')}><Star />Favourites</Chip>
          <Chip active={mode === 'recent'} onClick={() => setMode('recent')}><Clock />Recent</Chip>
        </div>
      </div>
      <div className="relative min-h-0 flex-1 overflow-y-auto p-3" data-testid="picker-grid">
        {q.items.length === 0 && !q.loading ? (
          <div className="grid h-full place-items-center text-center text-ink-3"><div><Upload className="mx-auto mb-2 size-7 text-brass" />
            <div className="font-display text-xl text-ink">Nothing here yet</div><div className="mt-1 max-w-xs">Click <b>Import</b>, drag images from Windows Explorer, or paste with Ctrl+V.</div></div></div>
        ) : <AssetGrid items={q.items} onPick={(a) => { if (target.replaceId && onReplace) { onReplace(target.replaceId, a); close() } else onPick([a]) }}
          onToggleFav={(a) => void api('assets:update', a.id, { favorite: !a.favorite }).then(() => useLibraryEvents.getState().bump())}
          onDelete={target.replaceId ? undefined : (a) => void deleteAssets([a])} />}
        {q.items.length < q.total && <div className="mt-3 text-center"><Button size="sm" onClick={q.more}>Show more ({q.total - q.items.length})</Button></div>}
        {importsOpen && (
          <div className="absolute inset-0 z-10 overflow-y-auto bg-card p-4" data-testid="picker-imports-panel">
            <div className="mb-3 flex items-center"><div className="font-display text-xl">Recent imports</div><Button size="sm" variant="ghost" className="ml-auto" onClick={() => setImportsOpen(false)}>Done</Button></div>
            <RecentImports compact />
          </div>
        )}
        {dragOver && <div className="pointer-events-none absolute inset-2 grid place-items-center rounded-xl border-2 border-dashed border-brass bg-brass-soft/80 font-display text-2xl">Drop to import into {cat?.label ?? seg.label}</div>}
      </div>
      <div className="flex items-center border-t border-line px-4 py-2 text-[11px] text-ink-3">
        <span>{q.total} item{q.total === 1 ? '' : 's'} · {target.replaceId ? 'click to replace' : 'click to add to its section, or drag onto the page'}</span>
        {busy ? <span className="ml-auto font-semibold text-brass" data-testid="picker-busy">{busy}</span>
          : <button className="ml-auto font-semibold text-ink-2 hover:text-danger" data-testid="picker-recent-imports" onClick={() => setImportsOpen(true)}>Remove an import…</button>}
      </div>
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }): React.JSX.Element {
  return <button onClick={onClick} className={cn('flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11.5px] text-ink-2 hover:bg-paper-2', active && 'bg-ink text-paper hover:bg-ink')}>{children}</button>
}
