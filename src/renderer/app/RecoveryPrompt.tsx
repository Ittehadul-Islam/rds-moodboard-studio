import { useEffect, useState } from 'react'
import type { RecoveryItem } from '@shared/ipc'
import { api } from '@renderer/lib/api'
import { Dialog } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import { timeAgo } from '@renderer/lib/utils'
import { toast } from '@renderer/components/ui/toast'

/** Shown once at startup when a recovery journal is newer than the saved board (crash / power loss). */
export function RecoveryPrompt(): React.JSX.Element | null {
  const [items, setItems] = useState<RecoveryItem[]>([])
  useEffect(() => { void api('boards:recoveries').then(setItems) }, [])
  if (items.length === 0) return null
  const resolve = async (accept: boolean): Promise<void> => {
    for (const i of items) await api('boards:recover', i.boardId, accept)
    setItems([])
    if (accept) toast.success('Unsaved work recovered', 'A version of the previous state was kept in history.')
  }
  return (
    <Dialog open onOpenChange={() => void resolve(false)} title="Recover unsaved work?"
      description="RDS Moodboard Studio closed unexpectedly. These moodboards have changes that were not saved."
      footer={<><Button onClick={() => void resolve(false)}>Discard</Button><Button variant="brass" data-testid="recover-accept" onClick={() => void resolve(true)}>Recover</Button></>}>
      <ul className="space-y-1">{items.map((i) => <li key={i.boardId} className="flex justify-between rounded-md bg-paper-2 px-3 py-2"><span className="font-medium">{i.boardName}</span><span className="text-ink-3">{timeAgo(i.at)}</span></li>)}</ul>
    </Dialog>
  )
}
