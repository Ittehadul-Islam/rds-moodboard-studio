import { useEffect, useState } from 'react'
import { Eraser, EyeOff, Eye, RefreshCw, Star, Trash2 } from 'lucide-react'
import type { Asset } from '@shared/library'
import type { Segment } from '@shared/scene'
import { LIBRARY, findCategory } from '@shared/taxonomy'
import { THEMES } from '@shared/types'
import { api } from '@renderer/lib/api'
import { Button } from '@renderer/components/ui/button'
import { Input, Label, Select } from '@renderer/components/ui/input'
import { Tip } from '@renderer/components/ui/misc'
import { confirmDialog } from '@renderer/components/ui/confirm'
import { toast } from '@renderer/components/ui/toast'
import { useAssets } from '@renderer/stores/assetStore'
import { AssetThumb } from './AssetGrid'
import { removeAssetBackground, replaceAssetImage } from './importer'
import { useLibraryEvents } from './libraryEvents'

/** Metadata editor + replace/delete for one library item. */
export function AssetEditor({ asset, onDeleted }: { asset: Asset; onDeleted: () => void }): React.JSX.Element {
  const [a, setA] = useState(asset)
  useEffect(() => setA(asset), [asset])
  const save = async (patch: Partial<Asset>): Promise<void> => {
    const next = await api('assets:update', a.id, patch as never)
    setA(next); useAssets.getState().put([next]); useLibraryEvents.getState().bump()
  }
  const field = (k: 'name' | 'code' | 'supplier' | 'color' | 'finish' | 'size', label: string): React.JSX.Element => (
    <div><Label>{label}</Label><Input data-testid={`asset-${k}`} className="h-8" defaultValue={a[k]} key={`${a.id}-${k}-${a.updatedAt}`} onBlur={(e) => { if (e.target.value !== a[k]) void save({ [k]: e.target.value }) }} /></div>
  )
  const cat = findCategory(a.segment, a.category)
  return (
    <div className="space-y-4 p-4" data-testid="asset-editor">
      <div className="checker overflow-hidden rounded-lg border border-line"><AssetThumb a={a} className="aspect-square w-full" /></div>
      <div className="text-[11px] text-ink-3">{a.width}×{a.height}px · {a.mime.replace('image/', '').toUpperCase()}{a.isPlaceholder ? ' · built-in sample' : ''}</div>
      <div className="flex gap-1.5">
        <Button size="sm" onClick={() => void save({ favorite: !a.favorite })}><Star className={a.favorite ? 'fill-brass text-brass' : ''} />{a.favorite ? 'Favourite' : 'Favourite'}</Button>
        <Button size="sm" onClick={() => void save({ hidden: !a.hidden })}>{a.hidden ? <><Eye />Unhide</> : <><EyeOff />Hide</>}</Button>
      </div>
      {field('name', 'Name')}
      <div className="grid grid-cols-2 gap-2">{field('code', 'Code')}{field('supplier', 'Supplier')}{field('color', 'Colour')}{field('finish', 'Finish')}{field('size', 'Size')}
        <div><Label>Price (optional)</Label><Input className="h-8" type="number" defaultValue={a.price ?? ''} key={`${a.id}-price`} onBlur={(e) => void save({ price: e.target.value === '' ? null : Number(e.target.value) })} /></div></div>
      <div><Label>Tags (comma separated)</Label><Input className="h-8" defaultValue={a.tags.join(', ')} key={`${a.id}-tags`} onBlur={(e) => void save({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} /></div>
      <div className="space-y-2 rounded-lg border border-line p-3">
        <div className="eyebrow">Category</div>
        <Select className="h-8 text-[12px]" value={a.segment} data-testid="asset-segment" onChange={(e) => { const seg = LIBRARY.find((s) => s.segment === e.target.value)!; void save({ segment: seg.segment as Segment, category: seg.categories[0]!.key, subcategory: '' }) }}>
          {LIBRARY.map((s) => <option key={s.segment} value={s.segment}>{s.label}</option>)}</Select>
        <Select className="h-8 text-[12px]" value={a.category} data-testid="asset-category" onChange={(e) => void save({ category: e.target.value, subcategory: '' })}>
          {LIBRARY.find((s) => s.segment === a.segment)?.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select>
        {cat && cat.subs.length > 0 && <Select className="h-8 text-[12px]" value={a.subcategory} onChange={(e) => void save({ subcategory: e.target.value })}><option value="">—</option>{cat.subs.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select>}
        <Select className="h-8 text-[12px]" value={a.style} onChange={(e) => void save({ style: e.target.value })}><option value="">Style: —</option>{THEMES.map((t) => <option key={t}>{t}</option>)}</Select>
        {cat?.facets.filter((f) => f.key !== 'style').map((f) => (
          <Select key={f.key} className="h-8 text-[12px]" value={a.attrs[f.key] ?? ''} onChange={(e) => void save({ attrs: { ...a.attrs, [f.key]: e.target.value } })}><option value="">{f.label}: —</option>{f.values.map((v) => <option key={v}>{v}</option>)}</Select>
        ))}
      </div>
      <div className="flex gap-2">
        <Button size="sm" data-testid="asset-replace" onClick={async () => { const [p] = await api('dialog:openImages', false); if (p) { const n = await replaceAssetImage(a.id, p); if (n) setA(n) } }}><RefreshCw />Replace image…</Button>
        {!a.mime.includes('svg') && <Tip label="Make a plain white/grey backdrop transparent (offline). Replaces the image everywhere it is used."><Button size="sm" data-testid="asset-remove-bg" onClick={async () => { const n = await removeAssetBackground(a); if (n) setA(n) }}><Eraser />Remove background</Button></Tip>}
        <Button size="sm" variant="ghost" className="text-danger" data-testid="asset-delete" onClick={async () => {
          const usage = await api('assets:usage', a.id)
          const ok = await confirmDialog({
            title: `Delete “${a.name}”?`, danger: true, confirmLabel: 'Delete',
            body: usage.length ? `It is used on ${usage.length} moodboard${usage.length === 1 ? '' : 's'} (${usage.slice(0, 3).map((u) => `${u.projectName} › ${u.boardName}`).join(', ')}${usage.length > 3 ? '…' : ''}). Those boards will show a “missing image” frame until you replace it.` : 'This removes the image from the library.'
          })
          if (!ok) return
          await api('assets:delete', a.id); useLibraryEvents.getState().bump(); toast.info('Deleted', a.name); onDeleted()
        }}><Trash2 />Delete</Button>
      </div>
    </div>
  )
}
