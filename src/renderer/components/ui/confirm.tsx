import { create } from 'zustand'
import { Dialog } from './dialog'
import { Button } from './button'
import { Input } from './input'
import { useEffect, useState } from 'react'

interface Req { title: string; body?: string; confirmLabel?: string; danger?: boolean; prompt?: { initial: string; placeholder?: string }; resolve: (v: string | boolean | null) => void }
const useConfirm = create<{ req: Req | null; set: (r: Req | null) => void }>((set) => ({ req: null, set: (req) => set({ req }) }))

export function confirmDialog(o: Omit<Req, 'resolve' | 'prompt'>): Promise<boolean> {
  return new Promise((resolve) => useConfirm.getState().set({ ...o, resolve: (v) => resolve(v === true) }))
}
export function promptDialog(o: Omit<Req, 'resolve' | 'prompt' | 'danger'> & { initial: string; placeholder?: string }): Promise<string | null> {
  return new Promise((resolve) => useConfirm.getState().set({ ...o, prompt: { initial: o.initial, placeholder: o.placeholder }, resolve: (v) => resolve(typeof v === 'string' ? v : null) }))
}

export function ConfirmHost(): React.JSX.Element | null {
  const { req, set } = useConfirm()
  const [val, setVal] = useState('')
  useEffect(() => { setVal(req?.prompt?.initial ?? '') }, [req])
  if (!req) return null
  const close = (v: string | boolean | null): void => { req.resolve(v); set(null) }
  const ok = (): void => close(req.prompt ? (val.trim() ? val.trim() : null) : true)
  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(null) }} title={req.title} description={req.body}
      footer={<><Button onClick={() => close(null)}>Cancel</Button>
        <Button data-testid="confirm-ok" variant={req.danger ? 'danger' : 'primary'} onClick={ok}>{req.confirmLabel ?? 'OK'}</Button></>}>
      {req.prompt ? <Input autoFocus value={val} placeholder={req.prompt.placeholder} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ok() }} data-testid="prompt-input" /> : null}
    </Dialog>
  )
}
