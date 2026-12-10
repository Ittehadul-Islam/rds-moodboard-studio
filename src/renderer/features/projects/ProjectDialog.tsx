import { useEffect, useState } from 'react'
import type { Project, ProjectInput } from '@shared/types'
import { THEMES } from '@shared/types'
import { Dialog } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import { Input, Label, Select } from '@renderer/components/ui/input'

export function ProjectDialog({ open, onOpenChange, initial, onSubmit }: {
  open: boolean; onOpenChange: (o: boolean) => void; initial?: Project | null; onSubmit: (v: ProjectInput) => Promise<void> | void
}): React.JSX.Element {
  const blank: ProjectInput = { name: '', client: '', location: '', code: '', date: new Date().toISOString().slice(0, 10), style: '' }
  const [v, setV] = useState<ProjectInput>(blank)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setV(initial ? { name: initial.name, client: initial.client, location: initial.location, code: initial.code, date: initial.date, style: initial.style } : blank)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial])
  const set = (k: keyof ProjectInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value })
  const submit = async (): Promise<void> => {
    if (!v.name.trim()) return
    setBusy(true)
    try { await onSubmit(v); onOpenChange(false) } finally { setBusy(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={initial ? 'Edit project' : 'New project'}
      description={initial ? undefined : 'A project holds the spaces and moodboards for one client job.'}
      footer={<><Button onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button variant="primary" data-testid="project-save" disabled={!v.name.trim() || busy} onClick={() => void submit()}>{initial ? 'Save' : 'Create project'}</Button></>}>
      <form className="grid grid-cols-2 gap-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="col-span-2"><Label htmlFor="p-name">Project name *</Label><Input id="p-name" data-testid="project-name" autoFocus value={v.name} onChange={set('name')} placeholder="e.g. Gulshan Residence" /></div>
        <div><Label htmlFor="p-client">Client</Label><Input id="p-client" data-testid="project-client" value={v.client} onChange={set('client')} /></div>
        <div><Label htmlFor="p-loc">Location</Label><Input id="p-loc" value={v.location} onChange={set('location')} /></div>
        <div><Label htmlFor="p-code">Project code</Label><Input id="p-code" value={v.code} onChange={set('code')} placeholder="RDS-2026-014" /></div>
        <div><Label htmlFor="p-date">Date</Label><Input id="p-date" type="date" value={v.date} onChange={set('date')} /></div>
        <div className="col-span-2"><Label htmlFor="p-style">Design style</Label>
          <Select id="p-style" value={v.style} onChange={set('style')}><option value="">—</option>{THEMES.map((t) => <option key={t}>{t}</option>)}</Select></div>
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}
