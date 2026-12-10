import { FolderInput, FolderOpen } from 'lucide-react'
import { api } from '@renderer/lib/api'
import { AppHeader } from '@renderer/app/AppHeader'
import { Button } from '@renderer/components/ui/button'
import { Label, Select } from '@renderer/components/ui/input'
import { useUi } from '@renderer/stores/uiStore'
import { toast } from '@renderer/components/ui/toast'
import { confirmDialog } from '@renderer/components/ui/confirm'
import type { ReactNode } from 'react'
import { BrandKitSection } from '@renderer/features/brand/BrandKitSection'
import { useTour } from '@renderer/features/onboarding/OnboardingTour'

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }): React.JSX.Element {
  return (
    <section className="grid grid-cols-[240px_1fr] gap-8 border-b border-line py-7">
      <div><h2 className="font-display text-xl font-semibold">{title}</h2>{hint && <p className="mt-1 text-ink-3">{hint}</p>}</div>
      <div>{children}</div>
    </section>
  )
}

export function SettingsView(): React.JSX.Element {
  const { info, setInfo, setDark } = useUi()
  if (!info) return <></>
  const change = async (move: boolean): Promise<void> => {
    if (move && !(await confirmDialog({ title: 'Move data to a new folder?', body: 'The database and library are copied to the folder you choose. The old folder is left untouched as a backup.', confirmLabel: 'Choose folder…' }))) return
    try {
      const next = await api('app:chooseDataFolder', move)
      if (next) { setInfo(next); toast.success('Data folder changed', next.dataDir) }
    } catch (e) { toast.error('Could not change data folder', (e as Error).message) }
  }
  return (
    <div className="flex h-full flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto px-10 py-8">
        <h1 className="mb-2 font-display text-[40px] font-semibold">Settings</h1>
        <Section title="Data folder" hint="Projects, library and thumbnails live here. Put it on an office shared drive to use the same data on several PCs (one PC edits at a time).">
          <Label>Current folder</Label>
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 font-mono text-[12px]" data-testid="data-dir">{info.dataDir}
            <Button size="iconSm" variant="ghost" className="ml-auto" aria-label="Open folder" onClick={() => void api('app:openPath', info.dataDir)}><FolderOpen /></Button></div>
          <div className="flex gap-2">
            <Button onClick={() => void change(true)}><FolderInput />Move data to…</Button>
            <Button variant="ghost" onClick={() => void change(false)}>Open existing data folder…</Button>
          </div>
          {info.readOnly && <p className="mt-3 text-danger">Read-only: open on {info.lockHeldBy}.</p>}
        </Section>
        <Section title="Brand kit" hint="Your office logo, title block, footer and watermark. Applied to new moodboards by default; re-apply on any board from its page properties.">
          <BrandKitSection />
        </Section>
        <Section title="Appearance">
          <Label>Theme</Label>
          <Select className="w-56" value={info.theme} onChange={(e) => {
            const theme = e.target.value as 'light' | 'dark' | 'system'
            void api('app:setTheme', theme); setInfo({ ...info, theme })
            setDark(theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches))
          }}><option value="system">Follow Windows</option><option value="light">Light</option><option value="dark">Dark</option></Select>
        </Section>
        <Section title="Getting started"><Button data-testid="replay-tour" onClick={() => useTour.getState().start()}>Show the welcome tour again</Button></Section>
        <Section title="About"><div className="text-ink-2">RDS Moodboard Studio v{info.version} · fully offline · open-source components (see licences in README).</div></Section>
      </main>
    </div>
  )
}
