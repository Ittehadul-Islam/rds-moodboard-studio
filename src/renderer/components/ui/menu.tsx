import * as M from '@radix-ui/react-dropdown-menu'
import * as C from '@radix-ui/react-context-menu'
import type { ReactNode } from 'react'
import { cn } from '@renderer/lib/utils'

export interface MenuItem { label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean; shortcut?: string; disabled?: boolean; separatorBefore?: boolean }

const content = 'animate-in z-50 min-w-48 rounded-lg border border-line bg-card p-1 shadow-pop'
const item = 'flex cursor-default select-none items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] outline-none data-[highlighted]:bg-paper-2 data-[disabled]:opacity-40 [&_svg]:size-4 [&_svg]:text-ink-3'

export function DropdownMenu({ trigger, items, align = 'end' }: { trigger: ReactNode; items: MenuItem[]; align?: 'start' | 'end' }): React.JSX.Element {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align={align} sideOffset={4} className={content} onClick={(e) => e.stopPropagation()}>
          {items.map((i) => [
            i.separatorBefore ? <M.Separator key={`${i.label}-sep`} className="my-1 h-px bg-line" /> : null,
            <M.Item key={i.label} disabled={i.disabled} onSelect={i.onSelect} className={cn(item, i.danger && 'text-danger [&_svg]:text-danger')}>
              {i.icon}{i.label}{i.shortcut ? <span className="ml-auto pl-4 text-[11px] text-ink-3">{i.shortcut}</span> : null}
            </M.Item>
          ])}
        </M.Content>
      </M.Portal>
    </M.Root>
  )
}

export function ContextMenu({ children, items }: { children: ReactNode; items: MenuItem[] }): React.JSX.Element {
  return (
    <C.Root>
      <C.Trigger asChild>{children}</C.Trigger>
      <C.Portal>
        <C.Content className={content}>
          {items.map((i) => [
            i.separatorBefore ? <C.Separator key={`${i.label}-sep`} className="my-1 h-px bg-line" /> : null,
            <C.Item key={i.label} disabled={i.disabled} onSelect={i.onSelect} className={cn(item, i.danger && 'text-danger [&_svg]:text-danger')}>
              {i.icon}{i.label}{i.shortcut ? <span className="ml-auto pl-4 text-[11px] text-ink-3">{i.shortcut}</span> : null}
            </C.Item>
          ])}
        </C.Content>
      </C.Portal>
    </C.Root>
  )
}
