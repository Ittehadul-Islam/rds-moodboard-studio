import { useState } from 'react'
import { TEMPLATES, type TemplateDef } from '@shared/templates'
import { THEME_DEFS, themeByName } from '@shared/themes'
import { pageSizeMm } from '@shared/units'
import { useBoard } from '@renderer/stores/boardStore'
import { Switch } from '@renderer/components/ui/misc'
import { toast } from '@renderer/components/ui/toast'
import { confirmDialog } from '@renderer/components/ui/confirm'
import { cn } from '@renderer/lib/utils'
import { runTemplate } from './themeFlow'
import { X } from 'lucide-react'
import { MAX_CUSTOM_SECTIONS } from '@shared/templates'
import { addSectionToBoard, createCustomSegment, removeSectionFromBoard, useCustomSegments } from '@renderer/features/library/customSegments'

/** Custom sections on this page: the template squeezes one of its own groups to make room, keeping its composition. */
function CustomSections(): React.JSX.Element | null {
  const current = useBoard((s) => s.scene.templateId)
  const onPage = useBoard((s) => s.scene.customSections)
  const list = useCustomSegments((s) => s.list)
  if (!current) return null
  const free = list.filter((c) => !onPage.some((x) => x.key === c.key))
  return (
    <div className="mt-2.5 border-t border-line pt-2" data-testid="tpl-sections">
      <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-3">Custom sections</div>
      <div className="flex flex-wrap gap-1">
        {onPage.map((c) => (
          <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-brass-soft py-0.5 pl-2 pr-1 text-[11.5px]" data-testid={`tpl-section-${c.key}`}>{c.name}
            <button aria-label={`Remove ${c.name} section`} className="grid size-4 place-items-center rounded-full hover:bg-paper-2 [&_svg]:size-3" onClick={() => void removeSectionFromBoard(c)}><X /></button></span>
        ))}
      </div>
      {onPage.length < MAX_CUSTOM_SECTIONS && (
        <select data-testid="tpl-add-section" value="" className="mt-1.5 h-7 w-full rounded-md border border-line bg-card px-2 text-[12px]"
          onChange={async (e) => {
            const v = e.target.value
            const seg = v === '__new' ? await createCustomSegment() : list.find((c) => c.key === v)
            if (seg) addSectionToBoard(seg)
          }}>
          <option value="">+ Add a section to this page…</option>
          {free.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          <option value="__new">New custom segment…</option>
        </select>
      )}
    </div>
  )
}

/** Tiny wireframe preview of a template's slots. */
function Thumb({ tpl, orientation }: { tpl: TemplateDef; orientation: 'portrait' | 'landscape' }): React.JSX.Element {
  const t = THEME_DEFS[0]!
  const L = tpl.build(orientation, t, {})
  const p = pageSizeMm(orientation)
  return (
    <svg viewBox={`0 0 ${p.w} ${p.h}`} className="h-full w-full">
      <rect width={p.w} height={p.h} fill="var(--color-card)" />
      {L.slots.map((s, i) => <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.mask === 'circle' ? s.w / 2 : 1} fill={s.role === 'hero' || s.role === 'inspiration' ? '#c9b89c' : '#e3d9c8'} />)}
      {L.statics.filter((e) => e.kind === 'text').map((e, i) => <rect key={`t${i}`} x={e.x} y={e.y + e.h * 0.3} width={e.w * 0.6} height={Math.max(1.5, e.h * 0.35)} fill="#8a7a62" opacity={0.7} />)}
      {L.palette ? <rect x={L.palette.x} y={L.palette.y} width={L.palette.w} height={L.palette.d} fill="#a8834f" opacity={0.5} /> : null}
    </svg>
  )
}

export function TemplatePanel(): React.JSX.Element {
  const orientation = useBoard((s) => s.scene.orientation)
  const current = useBoard((s) => s.scene.templateId)
  const style = useBoard((s) => s.scene.title.style)
  const [fill, setFill] = useState(true)
  const apply = async (tpl: TemplateDef): Promise<void> => {
    const n = useBoard.getState().scene.elements.filter((e) => e.kind === 'image').length
    if (n > 0 && !(await confirmDialog({ title: `Apply “${tpl.name}”?`, body: `${n} image(s) will be re-arranged into the template slots. You can undo this.`, confirmLabel: 'Arrange' }))) return
    const theme = themeByName(style ?? '') ?? THEME_DEFS.find((t) => t.templateId === tpl.id) ?? THEME_DEFS[0]!
    const r = await runTemplate(tpl, theme, fill)
    toast.success(`${tpl.name} applied`, `${r.placed} arranged${r.added ? `, ${r.added} suggested` : ''}${r.leftover ? `, ${r.leftover} left in place` : ''}`)
  }
  return (
    <div className="px-3 pb-2">
      <div className="grid grid-cols-3 gap-2">
        {TEMPLATES.map((t) => (
          <button key={t.id} data-testid={`tpl-${t.id}`} title={t.description} onClick={() => void apply(t)}
            className={cn('group flex flex-col items-center gap-1 rounded-md border border-line p-1 text-[10.5px] leading-tight hover:border-brass', current === t.id && 'border-brass bg-brass-soft')}>
            <div className={cn('overflow-hidden rounded-sm shadow-sm', orientation === 'portrait' ? 'h-[62px] w-[44px]' : 'h-[44px] w-[62px]')}><Thumb tpl={t} orientation={orientation} /></div>
            <span className="text-center">{t.name}</span>
          </button>
        ))}
      </div>
      <div className="mt-2"><Switch checked={fill} onChange={setFill} label="Fill empty slots from library" /></div>
      <CustomSections />
    </div>
  )
}
