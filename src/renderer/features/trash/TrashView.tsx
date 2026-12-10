import { RotateCcw, Trash2 } from 'lucide-react'
import { api, useQuery } from '@renderer/lib/api'
import { AppHeader } from '@renderer/app/AppHeader'
import { Button } from '@renderer/components/ui/button'
import { Empty } from '@renderer/components/ui/misc'
import { confirmDialog } from '@renderer/components/ui/confirm'
import { useUi } from '@renderer/stores/uiStore'
import { formatDate } from '@renderer/lib/utils'

export function TrashView(): React.JSX.Element {
  const items = useQuery(() => api('trash:list'), [])
  const readOnly = useUi((s) => s.info?.readOnly ?? false)
  return (
    <div className="flex h-full flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto px-10 py-8">
        <div className="eyebrow">Recoverable for 30 days</div>
        <h1 className="mb-6 font-display text-[40px] font-semibold">Trash</h1>
        {items.data?.length === 0 ? <Empty icon={<Trash2 />} title="Trash is empty" /> : (
          <table className="w-full overflow-hidden rounded-xl border border-line bg-card" data-testid="trash-table">
            <thead className="eyebrow border-b border-line text-left"><tr><th className="p-3">Name</th><th>Type</th><th>Deleted</th><th>Purged on</th><th /></tr></thead>
            <tbody>
              {items.data?.map((t) => (
                <tr key={t.id} className="border-b border-line last:border-0" data-testid="trash-row">
                  <td className="max-w-80 truncate p-3 font-medium" title={t.name}>{t.name}</td>
                  <td className="capitalize text-ink-2">{t.entityType}</td>
                  <td className="text-ink-2">{formatDate(t.deletedAt)}</td>
                  <td className="text-ink-2">{formatDate(t.purgeAt)}</td>
                  <td className="space-x-1 p-2 text-right">
                    <Button size="sm" disabled={readOnly} data-testid="trash-restore" onClick={async () => { await api('trash:restore', t.entityType, t.id); items.reload() }}><RotateCcw />Restore</Button>
                    <Button size="sm" variant="ghost" disabled={readOnly} className="text-danger" onClick={async () => {
                      if (await confirmDialog({ title: 'Delete forever?', body: `“${t.name}” and everything inside it will be permanently removed.`, confirmLabel: 'Delete forever', danger: true })) {
                        await api('trash:deleteForever', t.entityType, t.id); items.reload()
                      }
                    }}>Delete forever</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    </div>
  )
}
