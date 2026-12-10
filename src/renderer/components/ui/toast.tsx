import { create } from 'zustand'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@renderer/lib/utils'

type Kind = 'success' | 'error' | 'info'
interface Toast { id: number; kind: Kind; title: string; body?: string; action?: { label: string; run: () => void } }
interface ToastState { toasts: Toast[]; push: (t: Omit<Toast, 'id'>) => void; dismiss: (id: number) => void }

let seq = 0
export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => {
    const id = ++seq
    set({ toasts: [...get().toasts, { ...t, id }] })
    setTimeout(() => get().dismiss(id), t.kind === 'error' ? 8000 : 4500)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) })
}))

export const toast = {
  success: (title: string, body?: string, action?: Toast['action']) => useToasts.getState().push({ kind: 'success', title, body, action }),
  error: (title: string, body?: string) => useToasts.getState().push({ kind: 'error', title, body }),
  info: (title: string, body?: string) => useToasts.getState().push({ kind: 'info', title, body })
}

const ICON: Record<Kind, ReactNode> = { success: <CheckCircle2 className="text-ok" />, error: <AlertTriangle className="text-danger" />, info: <Info className="text-info" /> }

export function Toaster(): React.JSX.Element {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-80 flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} data-testid={`toast-${t.kind}`} className={cn('animate-in pointer-events-auto flex gap-3 rounded-lg border border-line bg-card p-3 shadow-pop [&_svg]:size-5 [&_svg]:shrink-0')}>
          {ICON[t.kind]}
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{t.title}</div>
            {t.body ? <div className="mt-0.5 break-words text-ink-2">{t.body}</div> : null}
            {t.action ? <button className="mt-1.5 text-[12px] font-semibold text-brass hover:underline" onClick={() => { t.action!.run(); dismiss(t.id) }}>{t.action.label}</button> : null}
          </div>
          <button onClick={() => dismiss(t.id)} className="text-ink-3 hover:text-ink" aria-label="Dismiss"><X className="!size-4" /></button>
        </div>
      ))}
    </div>
  )
}
