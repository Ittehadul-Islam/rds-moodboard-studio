import * as T from '@radix-ui/react-tooltip'
import * as S from '@radix-ui/react-switch'
import type { ReactNode } from 'react'
import type { BoardStatus } from '@shared/types'
import { cn } from '@renderer/lib/utils'

export function Tip({ label, children, side = 'bottom' }: { label: ReactNode; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }): React.JSX.Element {
  return (
    <T.Root delayDuration={350}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} className="animate-in z-[60] rounded-md bg-ink px-2 py-1 text-[11.5px] text-paper shadow-pop">{label}</T.Content>
      </T.Portal>
    </T.Root>
  )
}

const STATUS_STYLE: Record<BoardStatus, string> = {
  Draft: 'bg-paper-2 text-ink-2 border-line',
  Presented: 'bg-[#e6eef6] text-info border-[#c9d8e7] dark:bg-[#1f2a36] dark:border-[#2d3f52]',
  Approved: 'bg-[#e4efe3] text-ok border-[#c7dcc6] dark:bg-[#1f2d20] dark:border-[#2f4630]'
}
export function StatusBadge({ status, className }: { status: BoardStatus; className?: string }): React.JSX.Element {
  return <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider', STATUS_STYLE[status], className)}>
    <span className="size-1.5 rounded-full bg-current" />{status}</span>
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }): React.JSX.Element {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-ink-2">
      <S.Root checked={checked} onCheckedChange={onChange} className="relative h-5 w-9 rounded-full bg-line transition-colors data-[state=checked]:bg-brass">
        <S.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[18px]" />
      </S.Root>{label}
    </label>
  )
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }): React.JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line px-8 py-16 text-center">
      <div className="text-brass [&_svg]:size-8">{icon}</div>
      <div className="font-display text-2xl">{title}</div>
      {children ? <div className="max-w-sm text-ink-2">{children}</div> : null}
    </div>
  )
}
