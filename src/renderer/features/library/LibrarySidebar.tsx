import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Home, Lamp, Layers, Palette as PaletteIcon, Sofa, Sparkles, Type, Image as ImageIcon, Flower2, BadgeCheck, Paintbrush, LayoutTemplate, Shapes } from 'lucide-react'
import type { Segment } from '@shared/scene'
import { LIBRARY } from '@shared/taxonomy'
import { ROOM_TYPES, THEMES } from '@shared/types'
import { useBoard } from '@renderer/stores/boardStore'
import { api, useQuery } from '@renderer/lib/api'
import { cn } from '@renderer/lib/utils'
import { ElementsPanel } from '@renderer/features/editor/ElementsPanel'
import { PalettePanel } from './PalettePanel'
import { usePicker } from './AssetPicker'
import { useLibraryEvents } from './libraryEvents'
import { themeHooks } from './themeHooks'
import { TemplatePanel } from '@renderer/features/templates/TemplatePanel'
import { ThemeDialog } from '@renderer/features/templates/ThemeDialog'
import { CustomSegmentsPanel } from './customSegments'

function Section({ title, icon, children, defaultOpen = false, testId }: { title: string; icon: ReactNode; children: ReactNode; defaultOpen?: boolean; testId?: string }): React.JSX.Element {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="border-b border-line" data-testid={testId}>
      <button className="flex h-10 w-full items-center gap-2 px-3 text-left hover:bg-paper-2 [&_svg]:size-4" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="text-brass">{icon}</span><span className="flex-1 text-[12.5px] font-semibold">{title}</span>
        {open ? <ChevronDown className="text-ink-3" /> : <ChevronRight className="text-ink-3" />}
      </button>
      {open && <div className="pb-2">{children}</div>}
    </section>
  )
}

function CategoryList({ segment }: { segment: Segment }): React.JSX.Element {
  const open = usePicker((s) => s.open)
  const active = usePicker((s) => s.target)
  const version = useLibraryEvents((s) => s.version)
  const counts = useQuery(() => api('assets:counts', segment), [segment, version])
  const seg = LIBRARY.find((s) => s.segment === segment)!
  return (
    <ul className="px-2">
      {seg.categories.map((c) => (
        <li key={c.key}>
          <button data-testid={`cat-${segment}-${c.key}`} onClick={() => open({ segment, category: c.key })}
            className={cn('flex h-8 w-full items-center rounded-md px-2.5 text-left text-[12.5px] hover:bg-paper-2', active?.segment === segment && active.category === c.key && 'bg-brass-soft font-semibold')}>
            <span className="flex-1 truncate">{c.label}</span><span className="text-[11px] text-ink-3">{counts.data?.[c.key] ?? 0}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Chips<T extends string>({ values, current, onPick, testPrefix }: { values: readonly T[]; current: string; onPick: (v: T) => void; testPrefix: string }): React.JSX.Element {
  return <div className="flex flex-wrap gap-1 px-3">{values.map((v) => (
    <button key={v} data-testid={`${testPrefix}-${v}`} onClick={() => onPick(v)}
      className={cn('rounded-full border border-line px-2.5 py-1 text-[11.5px] hover:border-brass/60', current === v && 'border-brass bg-brass-soft font-semibold')}>{v}</button>
  ))}</div>
}

/** Left editor sidebar: one collapsible section per required moodboard segment. */
export function LibrarySidebar(): React.JSX.Element {
  const title = useBoard((s) => s.scene.title)
  const commit = useBoard((s) => s.commit)
  const open = usePicker((s) => s.open)
  const single = (segment: Segment, label: string): React.JSX.Element => (
    <button data-testid={`open-${segment}`} onClick={() => open({ segment })} className="mx-3 flex h-8 w-[calc(100%-24px)] items-center justify-center rounded-md border border-dashed border-line text-[12px] text-ink-2 hover:border-brass hover:text-ink">Browse {label}…</button>
  )
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" data-testid="library-sidebar">
      <Section title="Space / Room type" icon={<Home />} testId="sec-room">
        <Chips values={ROOM_TYPES} current={title.space ?? ''} testPrefix="roomtype" onPick={(v) => commit('Room type', (d) => { d.title.space = v })} />
      </Section>
      <Section title="Design theme" icon={<Paintbrush />} testId="sec-theme">
        <Chips values={THEMES} current={title.style ?? ''} testPrefix="theme" onPick={(v) => themeHooks.pick(v)} />
        <ThemeDialog />
      </Section>
      <Section title="Layout template" icon={<LayoutTemplate />} testId="sec-template"><TemplatePanel /></Section>
      <Section title="Colour palette" icon={<PaletteIcon />} testId="sec-palette"><PalettePanel /></Section>
      <Section title="Materials" icon={<Layers />} defaultOpen testId="sec-materials"><CategoryList segment="materials" /></Section>
      <Section title="Furniture" icon={<Sofa />} testId="sec-furniture"><CategoryList segment="furniture" /></Section>
      <Section title="Lighting" icon={<Lamp />} testId="sec-lighting"><CategoryList segment="lighting" /></Section>
      <Section title="Decor" icon={<Flower2 />} testId="sec-decor"><CategoryList segment="decor" /></Section>
      <Section title="Custom segments" icon={<Shapes />} testId="sec-custom"><CustomSegmentsPanel /></Section>
      <Section title="Inspiration & hero images" icon={<ImageIcon />} testId="sec-inspiration">{single('inspiration', 'inspiration')}</Section>
      <Section title="Logos" icon={<BadgeCheck />} testId="sec-logo">{single('logo', 'logos')}</Section>
      <Section title="Text, dividers & ornaments" icon={<Type />} testId="sec-elements"><ElementsPanel /></Section>
      <div className="px-3 py-4 text-[11px] leading-relaxed text-ink-3"><Sparkles className="mr-1 inline size-3.5 text-brass" />Tip: drag images from Windows Explorer straight onto the page, or paste with Ctrl+V.</div>
    </div>
  )
}
