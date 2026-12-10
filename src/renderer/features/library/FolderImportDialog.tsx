import { useMemo, useState } from 'react'
import { AlertTriangle, FolderTree } from 'lucide-react'
import type { FolderScanRow, ImportTarget } from '@shared/library'
import type { Segment } from '@shared/scene'
import { LIBRARY, findCategory, categoryLabel } from '@shared/taxonomy'
import { THEMES } from '@shared/types'
import { api } from '@renderer/lib/api'
import { Dialog } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import { Select } from '@renderer/components/ui/input'
import { toast } from '@renderer/components/ui/toast'
import { cn } from '@renderer/lib/utils'
import { importPaths, newBatch } from './importer'
import { deleteBatch } from './libraryDelete'

type Row = FolderScanRow & { include: boolean }
const keyOf = (r: Row): string => JSON.stringify([r.mapping.segment, r.mapping.category, r.mapping.subcategory, r.mapping.style, r.mapping.attrs])

/** Bulk-import a folder tree: preview the auto-mapping, fix it, then import. */
export function FolderImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }): React.JSX.Element {
  const [root, setRoot] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [sel, setSel] = useState<Set<number>>(new Set())
  const choose = async (): Promise<void> => {
    const dir = await api('dialog:openFolder'); if (!dir) return
    setBusy('Scanning…'); const r = await api('assets:scanFolder', dir); setBusy(null)
    setRoot(dir); setRows(r.rows.map((x) => ({ ...x, include: true }))); setSel(new Set())
    if (r.truncated) toast.info('Large folder', 'Only the first 10,000 images are listed.')
  }
  const patch = (idx: number[], m: Partial<Row['mapping']>): void => setRows((rs) => rs.map((r, i) => (idx.includes(i) ? { ...r, mapping: { ...r.mapping, ...m, confidence: 3 } } : r)))
  const groups = useMemo(() => {
    const g = new Map<string, Row[]>()
    for (const r of rows) if (r.include) g.set(keyOf(r), [...(g.get(keyOf(r)) ?? []), r])
    return [...g.values()]
  }, [rows])
  const doImport = async (): Promise<void> => {
    const total = groups.reduce((n, g) => n + g.length, 0); let done = 0, created = 0
    // the whole folder tree is one import, so it can be removed in one go (Library → Recent imports)
    const batch = newBatch(`Folder “${(root ?? '').split(/[\\/]/).filter(Boolean).pop() ?? 'library'}” (${total} images)`)
    for (const g of groups) {
      const m = g[0]!.mapping
      const target: ImportTarget = { segment: m.segment, category: m.category, subcategory: m.subcategory, style: m.style, attrs: m.attrs }
      const res = await importPaths(g.map((r) => r.absPath), target, (d) => setBusy(`Importing ${done + d}/${total}…`), batch)
      done += g.length; created += res.result.created.length
    }
    setBusy(null); toast.success('Library import finished', `${created} new item${created === 1 ? '' : 's'} added.`, created ? { label: 'Undo import', run: () => void deleteBatch(batch) } : undefined); onOpenChange(false); setRows([]); setRoot(null)
  }
  const unmatched = rows.filter((r) => r.include && r.mapping.confidence < 2).length
  const allSel = [...sel]
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Import library folder" className="w-[min(1100px,96vw)]"
      description="Folders are mapped to categories automatically, e.g. Furniture/Sofa/Modern/*.png or Materials/Marble/Floor/*.jpg. Check the mapping, fix anything amber, then import."
      footer={<>{busy && <span className="mr-auto self-center font-semibold text-brass" data-testid="folder-busy">{busy}</span>}<Button onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button variant="primary" data-testid="folder-import-confirm" disabled={!rows.some((r) => r.include) || !!busy} onClick={() => void doImport()}>Import {rows.filter((r) => r.include).length} images</Button></>}>
      {!root ? (
        <button onClick={() => void choose()} data-testid="folder-choose" className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line py-14 hover:border-brass">
          <FolderTree className="size-8 text-brass" /><span className="font-display text-xl">Choose a folder…</span><span className="text-ink-3">Sub-folders are included</span></button>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px]">
            <span className="truncate font-mono text-ink-2" title={root}>{root}</span><span className="text-ink-3">· {rows.length} images</span>
            {unmatched > 0 && <span className="flex items-center gap-1 text-[#9a6a12]"><AlertTriangle className="size-3.5" />{unmatched} need a category</span>}
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-ink-3">{sel.size ? `${sel.size} selected →` : 'Set selected →'}</span>
              <Select className="h-7 w-40 text-[12px]" value="" disabled={!sel.size} onChange={(e) => { const [s, c] = e.target.value.split('|'); patch(allSel, { segment: s as Segment, category: c!, subcategory: '' }) }}>
                <option value="">Category…</option>{LIBRARY.flatMap((s) => s.categories.map((c) => <option key={`${s.segment}|${c.key}`} value={`${s.segment}|${c.key}`}>{s.label} › {c.label}</option>))}</Select>
              <Select className="h-7 w-32 text-[12px]" value="" disabled={!sel.size} onChange={(e) => patch(allSel, { style: e.target.value })}><option value="">Style…</option>{THEMES.map((t) => <option key={t}>{t}</option>)}</Select>
            </div>
          </div>
          <div className="max-h-[52vh] overflow-y-auto rounded-lg border border-line" data-testid="folder-rows">
            <table className="w-full text-[12px]">
              <thead className="eyebrow sticky top-0 bg-card text-left"><tr><th className="w-8 p-2"><input type="checkbox" checked={sel.size === rows.length && rows.length > 0} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((_, i) => i)) : new Set())} /></th><th>File</th><th>Maps to</th><th>Sub-category</th><th>Style</th><th className="w-14">Import</th></tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const cat = findCategory(r.mapping.segment, r.mapping.category)
                  return (
                    <tr key={r.absPath} className={cn('border-t border-line', r.mapping.confidence < 2 && r.include && 'bg-[#fbf1dc] dark:bg-[#3a2f1c]')} data-testid="folder-row">
                      <td className="p-2"><input type="checkbox" checked={sel.has(i)} onChange={(e) => setSel((s) => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n })} /></td>
                      <td className="max-w-72 truncate py-1 font-mono text-[11px]" title={r.relPath}>{r.relPath}</td>
                      <td><Select className="h-7 text-[11.5px]" value={`${r.mapping.segment}|${r.mapping.category}`} aria-label="Category" onChange={(e) => { const [s, c] = e.target.value.split('|'); patch([i], { segment: s as Segment, category: c!, subcategory: '' }) }}>
                        {LIBRARY.flatMap((s) => s.categories.map((c) => <option key={`${s.segment}|${c.key}`} value={`${s.segment}|${c.key}`}>{s.label} › {c.label}</option>))}</Select></td>
                      <td>{cat && cat.subs.length ? <Select className="h-7 text-[11.5px]" value={r.mapping.subcategory} onChange={(e) => patch([i], { subcategory: e.target.value })}><option value="">—</option>{cat.subs.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select> : <span className="text-ink-3">—</span>}</td>
                      <td className="text-ink-2">{r.mapping.style || Object.values(r.mapping.attrs).join(', ') || '—'}</td>
                      <td className="text-center"><input type="checkbox" checked={r.include} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, include: e.target.checked } : x)))} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-2 text-[11px] text-ink-3">{groups.length} destination{groups.length === 1 ? '' : 's'}: {groups.slice(0, 4).map((g) => categoryLabel(g[0]!.mapping.segment, g[0]!.mapping.category, g[0]!.mapping.subcategory)).join(' · ')}{groups.length > 4 ? '…' : ''}. Duplicates (same file content) are skipped automatically.</div>
        </>
      )}
    </Dialog>
  )
}
