import { useEffect, useState, type ReactNode } from 'react'
import * as Slider from '@radix-ui/react-slider'
import { cn } from '@renderer/lib/utils'

export function Row({ label, children, className }: { label: string; children: ReactNode; className?: string }): React.JSX.Element {
  return <div className={cn('flex items-center gap-2', className)}><span className="w-[72px] shrink-0 text-[11px] text-ink-3">{label}</span><div className="flex min-w-0 flex-1 items-center gap-1.5">{children}</div></div>
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }): React.JSX.Element {
  return <section className="border-b border-line px-4 py-3.5"><div className="mb-2.5 flex items-center"><span className="eyebrow">{title}</span><div className="ml-auto">{right}</div></div><div className="space-y-2">{children}</div></section>
}

/** Number input that commits on blur/Enter (keeps undo history clean). */
export function NumField({ value, onChange, step = 1, min, max, suffix, testId, label }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string; testId?: string; label?: string }): React.JSX.Element {
  const [txt, setTxt] = useState(fmt(value))
  useEffect(() => setTxt(fmt(value)), [value])
  const commit = (): void => {
    let n = Number(txt.replace(',', '.'))
    if (!Number.isFinite(n)) return setTxt(fmt(value))
    if (min !== undefined) n = Math.max(min, n)
    if (max !== undefined) n = Math.min(max, n)
    if (n !== value) onChange(n); else setTxt(fmt(value))
  }
  return (
    <label className="relative flex h-7 min-w-0 flex-1 items-center rounded-md border border-line bg-card focus-within:ring-2 focus-within:ring-brass/40">
      {label ? <span className="pl-2 text-[10.5px] font-semibold text-ink-3">{label}</span> : null}
      <input data-testid={testId} className="h-full w-full min-w-0 bg-transparent px-2 text-[12px] tabular-nums outline-none" value={txt} onChange={(e) => setTxt(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const n = value + (e.key === 'ArrowUp' ? step : -step) * (e.shiftKey ? 10 : 1); onChange(min !== undefined ? Math.max(min, n) : n) } }} />
      {suffix ? <span className="pr-2 text-[10.5px] text-ink-3">{suffix}</span> : null}
    </label>
  )
}
const fmt = (n: number): string => String(Math.round(n * 100) / 100)

export function SliderField({ value, onChange, min = 0, max = 1, step = 0.01, testId }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; testId?: string }): React.JSX.Element {
  return (
    <Slider.Root data-testid={testId} className="relative flex h-5 flex-1 touch-none select-none items-center" value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0]!)}>
      <Slider.Track className="relative h-1 grow rounded-full bg-line"><Slider.Range className="absolute h-full rounded-full bg-brass" /></Slider.Track>
      <Slider.Thumb className="block size-3.5 rounded-full border border-brass bg-card shadow focus:outline-none focus:ring-2 focus:ring-brass/40" aria-label="value" />
    </Slider.Root>
  )
}

export function ColorField({ value, onChange, testId }: { value: string; onChange: (v: string) => void; testId?: string }): React.JSX.Element {
  const [txt, setTxt] = useState(value)
  useEffect(() => setTxt(value), [value])
  const commit = (v: string): void => { const t = v.trim(); if (/^#?[0-9a-f]{6}$/i.test(t)) onChange(t.startsWith('#') ? t.toLowerCase() : `#${t.toLowerCase()}`); else setTxt(value) }
  return (
    <div className="flex h-7 flex-1 items-center gap-1.5 rounded-md border border-line bg-card pl-1">
      <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value)} className="size-5 cursor-pointer rounded border-0 bg-transparent p-0" aria-label="Pick colour" />
      <input data-testid={testId} value={txt} onChange={(e) => setTxt(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value) }}
        className="h-full w-full min-w-0 bg-transparent font-mono text-[11.5px] uppercase outline-none" />
    </div>
  )
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void }): React.JSX.Element {
  return (
    <div className="flex h-7 flex-1 rounded-md border border-line bg-card p-0.5">
      {options.map((o) => <button key={o.v} title={o.title} onClick={() => onChange(o.v)} className={cn('flex flex-1 items-center justify-center rounded text-[11px] text-ink-2 [&_svg]:size-3.5', value === o.v && 'bg-paper-2 font-semibold text-ink')}>{o.label}</button>)}
    </div>
  )
}
