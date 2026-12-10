import { useEffect, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { LOGO_POSITIONS, TITLE_FIELDS, TITLE_FIELD_LABEL, type BrandKit } from '@shared/brand'
import { thumbUrl } from '@shared/library'
import { FONT_FAMILIES } from '@shared/fonts'
import { api, useQuery } from '@renderer/lib/api'
import { Button } from '@renderer/components/ui/button'
import { Input, Label, Select } from '@renderer/components/ui/input'
import { Switch } from '@renderer/components/ui/misc'
import { toast } from '@renderer/components/ui/toast'
import { cn } from '@renderer/lib/utils'
import { importPaths } from '@renderer/features/library/importer'
import { useBrand } from './brandStore'

/** Office Brand Kit editor (Settings): logo, position, title block, footer, watermark, apply by default. */
export function BrandKitSection(): React.JSX.Element {
  const { kit, load, save } = useBrand()
  const [k, setK] = useState<BrandKit | null>(kit)
  const [v, setV] = useState(0)
  const logos = useQuery(() => api('assets:list', { segment: 'logo', limit: 60 }), [v])
  useEffect(() => { void load().then(setK) }, [load])
  if (!k) return <div className="text-ink-3">Loading…</div>
  const upd = (patch: Partial<BrandKit>): void => setK({ ...k, ...patch })
  const upload = async (): Promise<void> => {
    const paths = await api('dialog:openImages', false)
    if (!paths.length) return
    const out = await importPaths(paths, { segment: 'logo', category: '' })
    const a = out.result.created[0] ?? out.result.duplicates[0]?.existing
    if (a) { upd({ logoAssetId: a.id }); setV(v + 1) }
  }
  const doSave = async (): Promise<void> => {
    try { await save(k); toast.success('Brand kit saved', k.applyByDefault ? 'New moodboards get it automatically.' : undefined) } catch (e) { toast.error('Could not save brand kit', (e as Error).message) }
  }
  return (
    <div className="space-y-5" data-testid="brand-kit">
      <div>
        <Label>Office logo (PNG, JPG or SVG)</Label>
        <div className="flex flex-wrap items-center gap-2">
          {(logos.data?.items ?? []).map((a) => (
            <button key={a.id} data-testid="brand-logo-option" onClick={() => upd({ logoAssetId: a.id })} title={a.name}
              className={cn('flex h-14 w-20 items-center justify-center rounded-md border bg-white p-1', k.logoAssetId === a.id ? 'border-brass ring-2 ring-brass/40' : 'border-line')}>
              <img src={thumbUrl(a)} alt={a.name} className="max-h-full max-w-full object-contain" />
            </button>
          ))}
          <Button variant="outline" data-testid="brand-upload-logo" onClick={() => void upload()}><ImagePlus />Upload logo</Button>
          {k.logoAssetId && <Button variant="ghost" size="sm" onClick={() => upd({ logoAssetId: null })}><X />No logo</Button>}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div><Label>Logo position</Label>
          <Select data-testid="brand-position" value={k.logoPosition} onChange={(e) => upd({ logoPosition: e.target.value as BrandKit['logoPosition'] })}>
            {LOGO_POSITIONS.map((p) => <option key={p} value={p}>{p.replace('-', ' ')}</option>)}
          </Select></div>
        <div><Label>Logo width (mm)</Label><Input type="number" min={10} max={120} value={k.logoWidth} onChange={(e) => upd({ logoWidth: Math.min(120, Math.max(10, Number(e.target.value) || 38)) })} /></div>
        <div><Label>Brand font</Label><Select value={k.font} onChange={(e) => upd({ font: e.target.value })}>{FONT_FAMILIES.map((f) => <option key={f}>{f}</option>)}</Select></div>
        <div><Label>Office name</Label><Input data-testid="brand-office" value={k.officeName} onChange={(e) => upd({ officeName: e.target.value })} placeholder="RDS Architects" /></div>
        <div><Label>Default designer</Label><Input value={k.designer} onChange={(e) => upd({ designer: e.target.value })} /></div>
        <div><Label>Accent colour</Label><Input type="color" className="h-9 p-1" value={k.accent} onChange={(e) => upd({ accent: e.target.value })} /></div>
      </div>
      <div>
        <Switch checked={k.titleBlock.enabled} onChange={(enabled) => upd({ titleBlock: { ...k.titleBlock, enabled } })} label="Title block along the bottom" />
        {k.titleBlock.enabled && <div className="mt-2 flex flex-wrap gap-1.5">{TITLE_FIELDS.map((f) => {
          const on = k.titleBlock.fields.includes(f)
          return <button key={f} onClick={() => upd({ titleBlock: { ...k.titleBlock, fields: on ? k.titleBlock.fields.filter((x) => x !== f) : TITLE_FIELDS.filter((x) => x === f || k.titleBlock.fields.includes(x)) } })}
            className={cn('rounded-full border px-2.5 py-0.5 text-[12px]', on ? 'border-brass bg-brass-soft' : 'border-line text-ink-3')}>{TITLE_FIELD_LABEL[f]}</button>
        })}</div>}
      </div>
      <div className="grid grid-cols-[auto_1fr] items-center gap-3">
        <Switch checked={k.footer.enabled} onChange={(enabled) => upd({ footer: { ...k.footer, enabled } })} label="Footer" />
        <Input data-testid="brand-footer" disabled={!k.footer.enabled} value={k.footer.text} onChange={(e) => upd({ footer: { ...k.footer, text: e.target.value } })} placeholder="Address · phone · website" />
        <Switch checked={k.watermark.enabled} onChange={(enabled) => upd({ watermark: { ...k.watermark, enabled } })} label="Watermark" />
        <Input disabled={!k.watermark.enabled} value={k.watermark.text} onChange={(e) => upd({ watermark: { ...k.watermark, text: e.target.value } })} />
      </div>
      <div className="flex items-center justify-between border-t border-line pt-4">
        <Switch checked={k.applyByDefault} onChange={(applyByDefault) => upd({ applyByDefault })} label="Apply to every new moodboard" />
        <Button variant="primary" data-testid="brand-save" onClick={() => void doSave()}>Save brand kit</Button>
      </div>
    </div>
  )
}
