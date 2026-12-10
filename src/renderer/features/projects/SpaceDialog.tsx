import { useEffect, useState } from 'react'
import type { RoomType } from '@shared/types'
import { ROOM_TYPES } from '@shared/types'
import { Dialog } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import { Input, Label } from '@renderer/components/ui/input'
import { cn } from '@renderer/lib/utils'

export function SpaceDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (o: boolean) => void; onSubmit: (v: { name: string; roomType: RoomType; customType: string }) => Promise<void> }): React.JSX.Element {
  const [roomType, setRoomType] = useState<RoomType>('Living')
  const [name, setName] = useState('')
  const [customType, setCustom] = useState('')
  useEffect(() => { if (open) { setRoomType('Living'); setName(''); setCustom('') } }, [open])
  const submit = async (): Promise<void> => { await onSubmit({ name: name.trim() || (roomType === 'Custom' ? customType || 'Custom' : roomType), roomType, customType }); onOpenChange(false) }
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Add space" description="A whole apartment or an individual room." className="w-[min(620px,92vw)]"
      footer={<><Button onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="primary" data-testid="space-save" onClick={() => void submit()}>Add space</Button></>}>
      <Label>Room type</Label>
      <div className="mb-4 grid grid-cols-3 gap-1.5">
        {ROOM_TYPES.map((r) => (
          <button key={r} data-testid={`room-${r}`} onClick={() => setRoomType(r)}
            className={cn('rounded-lg border border-line px-3 py-2 text-left text-[12.5px] hover:border-brass/60', roomType === r && 'border-brass bg-brass-soft font-semibold')}>{r}</button>
        ))}
      </div>
      {roomType === 'Custom' && <div className="mb-3"><Label>Custom type</Label><Input value={customType} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. Home Theatre" /></div>}
      <Label>Name (optional)</Label>
      <Input data-testid="space-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={roomType === 'Custom' ? customType || 'Custom' : roomType} />
    </Dialog>
  )
}
