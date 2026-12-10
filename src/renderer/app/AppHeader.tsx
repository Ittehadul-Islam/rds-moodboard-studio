import { FolderOpen, Library, Moon, Settings, Sun, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useUi, type Route } from '@renderer/stores/uiStore'
import { api } from '@renderer/lib/api'
import { cn } from '@renderer/lib/utils'
import { Tip } from '@renderer/components/ui/misc'

export function BrandMark({ className }: { className?: string }): React.JSX.Element {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 32 32" className="size-7 text-brass" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="1.6" d="M4 28V12a12 12 0 0 1 24 0v16M10 28V14a6 6 0 0 1 12 0v14M16 4v4" /></svg>
      <div className="leading-none">
        <div className="font-display text-[19px] font-semibold tracking-wide">RDS Moodboard</div>
        <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.32em] text-ink-3">Studio</div>
      </div>
    </div>
  )
}

export function AppHeader({ children }: { children?: ReactNode }): React.JSX.Element {
  const { route, navigate, dark, setDark } = useUi()
  const nav: { r: Route; label: string; icon: ReactNode; testId: string }[] = [
    { r: { name: 'dashboard' }, label: 'Projects', icon: <FolderOpen />, testId: 'nav-projects' },
    { r: { name: 'library' }, label: 'Library', icon: <Library />, testId: 'nav-library' },
    { r: { name: 'trash' }, label: 'Trash', icon: <Trash2 />, testId: 'nav-trash' },
    { r: { name: 'settings' }, label: 'Settings', icon: <Settings />, testId: 'nav-settings' }
  ]
  const toggle = (): void => { setDark(!dark); void api('app:setTheme', dark ? 'light' : 'dark') }
  return (
    <header className="flex h-14 shrink-0 items-center gap-6 border-b border-line bg-card/70 px-5 backdrop-blur">
      <button onClick={() => navigate({ name: 'dashboard' })}><BrandMark /></button>
      <nav className="flex items-center gap-1">
        {nav.map((n) => (
          <button key={n.label} data-testid={n.testId} onClick={() => navigate(n.r)}
            className={cn('flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-medium text-ink-2 hover:bg-paper-2 hover:text-ink [&_svg]:size-4',
              route.name === n.r.name && 'bg-paper-2 text-ink')}>{n.icon}{n.label}</button>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        {children}
        <Tip label={dark ? 'Light mode' : 'Dark mode'}>
          <button onClick={toggle} data-testid="theme-toggle" className="grid size-8 place-items-center rounded-md text-ink-2 hover:bg-paper-2 [&_svg]:size-4">{dark ? <Sun /> : <Moon />}</button>
        </Tip>
      </div>
    </header>
  )
}
