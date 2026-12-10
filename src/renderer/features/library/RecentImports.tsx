import { useEffect, useState } from 'react'
import { History, Trash2 } from 'lucide-react'
import type { ImportBatch } from '@shared/library'
import { api } from '@renderer/lib/api'
import { Button } from '@renderer/components/ui/button'
import { formatDate } from '@renderer/lib/utils'
import { useLibraryEvents } from './libraryEvents'
import { deleteBatch } from './libraryDelete'

/** Recent imports (files, folders, pastes), each removable in one click — for a mistaken import. */
export function RecentImports({ compact = false }: { compact?: boolean }): React.JSX.Element {
  const version = useLibraryEvents((s) => s.version)
  const [list, setList] = useState<ImportBatch[] | null>(null)
  useEffect(() => { let alive = true; void api('assets:batches').then((l) => alive && setList(l), () => alive && setList([])); return () => { alive = false } }, [version])
  return (
    <div className={compact ? '' : 'p-4'} data-testid="recent-imports">
      {!compact && <div className="eyebrow mb-2 flex items-center gap-1.5 [&_svg]:size-3.5"><History />Recent imports</div>}
      {list && list.length === 0 && <div className="text-[12px] text-ink-3">Nothing imported yet. Each import you make shows here and can be removed in one click.</div>}
      <ul className="space-y-1.5">
        {list?.map((b) => (
          <li key={b.id} data-testid="import-batch" className="flex items-center gap-2 rounded-lg border border-line bg-card px-2.5 py-2">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-medium" title={b.label}>{b.label}</div>
              <div className="text-[11px] text-ink-3">{b.count} item{b.count === 1 ? '' : 's'} · {formatDate(b.createdAt)}</div>
            </div>
            <Button size="sm" variant="ghost" className="text-danger" data-testid="import-batch-remove" onClick={() => void deleteBatch(b)}><Trash2 />Remove</Button>
          </li>
        ))}
      </ul>
      {!compact && <p className="mt-3 text-[11px] leading-snug text-ink-3">Select items in the grid to edit or delete them. Ctrl/Shift-click selects several.</p>}
    </div>
  )
}
