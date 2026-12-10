import { useEffect, useState } from 'react'
import { ImageOff, Star, Trash2 } from 'lucide-react'
import type { Asset, AssetQuery } from '@shared/library'
import { thumbUrl } from '@shared/library'
import { api } from '@renderer/lib/api'
import { useAssets } from '@renderer/stores/assetStore'
import { cn } from '@renderer/lib/utils'
import { setDragPayload } from '@renderer/features/editor/dragData'
import { useLibraryEvents } from './libraryEvents'

export function AssetThumb({ a, className }: { a: Asset; className?: string }): React.JSX.Element {
  const [err, setErr] = useState(false)
  return err ? <div className={cn('grid place-items-center bg-paper-2 text-ink-3', className)}><ImageOff className="size-5" /></div>
    : <img src={thumbUrl(a)} alt={a.name} loading="lazy" decoding="async" draggable={false} onError={() => setErr(true)} className={cn('object-contain', className)} />
}

export function useAssetQuery(q: AssetQuery, pageSize = 120): { items: Asset[]; total: number; loading: boolean; more: () => void; reload: () => void } {
  const version = useLibraryEvents((s) => s.version)
  const [items, setItems] = useState<Asset[]>([])
  const [total, setTotal] = useState(0)
  const [limit, setLimit] = useState(pageSize)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const key = JSON.stringify(q)
  useEffect(() => { setLimit(pageSize) }, [key, pageSize])
  useEffect(() => {
    let alive = true
    setLoading(true)
    void api('assets:list', { ...q, limit }).then((r) => { if (!alive) return; setItems(r.items); setTotal(r.total); setLoading(false); useAssets.getState().put(r.items) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, limit, version, tick])
  return { items, total, loading, more: () => setLimit((l) => l + pageSize), reload: () => setTick((t) => t + 1) }
}

export function AssetGrid({ items, onPick, onToggleFav, onDelete, selected, onSelect, size = 'md', testId = 'asset-tile' }: {
  items: Asset[]; onPick?: (a: Asset) => void; onToggleFav?: (a: Asset) => void; onDelete?: (a: Asset) => void; selected?: Set<string>; onSelect?: (a: Asset, additive: boolean) => void; size?: 'sm' | 'md'; testId?: string
}): React.JSX.Element {
  return (
    <div className={cn('grid gap-2', size === 'sm' ? 'grid-cols-[repeat(auto-fill,minmax(84px,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(112px,1fr))]')}>
      {items.map((a) => (
        <div key={a.id} data-testid={testId} data-asset-id={a.id} title={`${a.name}${a.code ? ` · ${a.code}` : ''}`} draggable
          onDragStart={(e) => setDragPayload(e, { kind: 'asset', assetId: a.id })}
          onClick={(e) => (onSelect ? onSelect(a, e.shiftKey || e.ctrlKey) : onPick?.(a))} onDoubleClick={() => onSelect && onPick?.(a)}
          className={cn('group relative cursor-pointer overflow-hidden rounded-lg border border-line bg-card transition hover:border-brass/70 hover:shadow-card [content-visibility:auto]',
            selected?.has(a.id) && 'border-brass ring-2 ring-brass/40', a.hidden && 'opacity-50')}>
          <div className="checker aspect-square"><AssetThumb a={a} className="size-full" /></div>
          <div className="truncate px-1.5 pt-1 text-[11px] leading-tight">{a.name}</div>
          <div className="truncate px-1.5 pb-1 font-mono text-[9.5px] leading-tight text-ink-3" data-testid="tile-code">{a.code || '\u00a0'}</div>
          {a.isPlaceholder && <span className="absolute left-1 top-1 rounded bg-card/90 px-1 text-[9px] font-semibold uppercase tracking-wider text-ink-3">Sample</span>}
          {onToggleFav && (
            <button aria-label={a.favorite ? 'Unfavourite' : 'Favourite'} data-testid="fav-toggle" onClick={(e) => { e.stopPropagation(); onToggleFav(a) }}
              className={cn('absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-card/90 text-ink-3 hover:text-brass', !a.favorite && 'opacity-0 group-hover:opacity-100')}>
              <Star className={cn('size-3.5', a.favorite && 'fill-brass text-brass')} />
            </button>
          )}
          {onDelete && (
            <button aria-label={`Delete ${a.name} from the library`} title="Delete from library" data-testid="tile-delete" onClick={(e) => { e.stopPropagation(); onDelete(a) }}
              className="absolute right-1 top-8 grid size-6 place-items-center rounded-full bg-card/90 text-ink-3 opacity-0 hover:text-danger group-hover:opacity-100">
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
