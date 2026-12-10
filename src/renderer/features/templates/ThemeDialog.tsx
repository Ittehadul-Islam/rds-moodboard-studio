import { useState } from 'react'
import { create } from 'zustand'
import { themeByName } from '@shared/themes'
import { templateById } from '@shared/templates'
import { ALL_THEME_PARTS, type ThemeApplyOptions } from '@shared/themeApply'
import type { ThemeName } from '@shared/types'
import { Dialog } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import { toast } from '@renderer/components/ui/toast'
import { runTheme } from './themeFlow'

export const useThemeDialog = create<{ theme: ThemeName | null; open: (t: ThemeName) => void; close: () => void }>((set) => ({
  theme: null, open: (theme) => set({ theme }), close: () => set({ theme: null })
}))

const PARTS: { key: keyof ThemeApplyOptions; label: string; hint: (t: NonNullable<ReturnType<typeof themeByName>>) => string }[] = [
  { key: 'palette', label: 'Colour palette', hint: (t) => t.palette.map((p) => p.name).join(', ') },
  { key: 'fonts', label: 'Fonts', hint: (t) => `${t.fonts.title} · ${t.fonts.script} · ${t.fonts.body}` },
  { key: 'background', label: 'Page background', hint: (t) => t.background.toUpperCase() },
  { key: 'template', label: 'Layout template (auto-arrange items)', hint: (t) => templateById(t.templateId)?.name ?? '' },
  { key: 'materials', label: 'Fill empty slots with suggested library items', hint: (t) => t.materials.map((m) => m[2] ?? m[1]).join(', ') || 'Any' }
]

/** Picking a design theme suggests palette, fonts, background, template and materials. Each part can be switched off. */
export function ThemeDialog(): React.JSX.Element {
  const name = useThemeDialog((s) => s.theme)
  const close = useThemeDialog((s) => s.close)
  const [opts, setOpts] = useState<ThemeApplyOptions>(ALL_THEME_PARTS)
  const [busy, setBusy] = useState(false)
  const t = name ? themeByName(name) : undefined
  const apply = async (): Promise<void> => {
    if (!t) return
    setBusy(true)
    try {
      const r = await runTheme(t, opts)
      toast.success(`${t.name} applied`, opts.template ? `${r.placed} item(s) arranged${r.added ? `, ${r.added} suggested` : ''}` : undefined)
      close()
    } catch (e) { toast.error('Could not apply theme', (e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Dialog open={!!t} onOpenChange={(o) => { if (!o) close() }} title={t?.name ?? ''} description={t?.tagline}
      footer={<>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="primary" data-testid="theme-apply" disabled={busy} onClick={() => void apply()}>{busy ? 'Applying…' : 'Apply theme'}</Button>
      </>}>
      {t ? <div data-testid="theme-dialog" className="space-y-3">
        <div className="flex h-12 overflow-hidden rounded-md border border-line">{t.palette.map((p) => <div key={p.hex} title={`${p.name} ${p.hex}`} className="flex-1" style={{ background: p.hex }} />)}</div>
        <div className="rounded-md border border-line px-4 py-3" style={{ background: t.background, color: t.ink }}>
          <div style={{ fontFamily: t.fonts.title }} className="text-xl font-semibold tracking-wide">{t.name.toUpperCase()}</div>
          <div style={{ fontFamily: t.fonts.script, color: t.accent }} className="text-2xl leading-tight">Moodboard</div>
          <div style={{ fontFamily: t.fonts.body }} className="text-[11px]">{t.tagline}</div>
        </div>
        <div className="space-y-1.5">
          {PARTS.map((p) => (
            <label key={p.key} className="flex cursor-pointer items-start gap-2.5 rounded-md px-1 py-1 hover:bg-paper-2">
              <input type="checkbox" data-testid={`theme-part-${p.key}`} className="mt-0.5 accent-[var(--color-brass)]" checked={opts[p.key]} disabled={p.key === 'materials' && !opts.template}
                onChange={(e) => setOpts({ ...opts, [p.key]: e.target.checked })} />
              <span><span className="block text-[13px] font-medium">{p.label}</span><span className="block text-[11.5px] text-ink-3">{p.hint(t)}</span></span>
            </label>
          ))}
        </div>
        <p className="text-[11.5px] text-ink-3">Everything stays editable afterwards, and one Undo reverts it.</p>
      </div> : null}
    </Dialog>
  )
}
