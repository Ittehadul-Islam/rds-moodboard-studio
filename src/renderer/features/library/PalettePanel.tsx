import { useMemo, useState } from 'react'
import { Droplet, ImageDown, Plus, Save, Trash2, X } from 'lucide-react'
import type { SwatchElement } from '@shared/scene'
import { makeSwatch } from '@shared/elements'
import { addColor as addPaletteColor, boardLayout, setPalette } from '@shared/slots'
import { THEME_DEFS } from '@shared/themes'
import { isDark, normalizeHex, parseRgb } from '@shared/palette'
import { pageSizeMm } from '@shared/units'
import { useBoard } from '@renderer/stores/boardStore'
import { useAssets } from '@renderer/stores/assetStore'
import { api, useQuery } from '@renderer/lib/api'
import { processImage } from '@renderer/lib/imageProcess'
import { Button } from '@renderer/components/ui/button'
import { Input, Select } from '@renderer/components/ui/input'
import { Switch, Tip } from '@renderer/components/ui/misc'
import { promptDialog } from '@renderer/components/ui/confirm'
import { toast } from '@renderer/components/ui/toast'
import { nanoid } from 'nanoid'

declare global { interface Window { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } } }

/** Working palette (4–8 swatches): HEX/RGB input, eyedropper, extract-from-image, theme presets, saved palettes. */
export function PalettePanel(): React.JSX.Element {
  const [colors, setColors] = useState<string[]>(THEME_DEFS.find((t) => t.name === 'Art Deco')!.palette.map((p) => p.hex))
  const [names, setNames] = useState<string[]>([])
  const [input, setInput] = useState('')
  const saved = useQuery(() => api('palettes:list'), [])
  const elements = useBoard((s) => s.scene.elements)
  const swatches = useMemo(() => elements.filter((e): e is SwatchElement => e.kind === 'swatch'), [elements])
  const showHex = swatches.length ? swatches.every((s) => s.showHex) : true

  const addColor = (raw: string): void => {
    const hex = normalizeHex(raw) ?? parseRgb(raw)
    if (!hex) { toast.error('Not a colour', 'Use HEX (#1F4D3A) or RGB (31, 77, 58).'); return }
    if (colors.length >= 8) { toast.info('A palette holds up to 8 colours'); return }
    setColors([...colors, hex]); setInput('')
  }
  const eyedrop = async (): Promise<void> => {
    if (!window.EyeDropper) { toast.info('Eyedropper not available on this system'); return }
    try { const r = await new window.EyeDropper().open(); addColor(r.sRGBHex) } catch { /* cancelled */ }
  }
  const extract = async (): Promise<void> => {
    // from the selected image on the board, else ask for a file
    const st = useBoard.getState()
    const sel = st.scene.elements.find((e) => st.selection.includes(e.id) && e.kind === 'image')
    try {
      let bytes: Uint8Array, name: string
      if (sel?.kind === 'image') {
        const a = useAssets.getState().byId[sel.assetId]
        if (!a) throw new Error('Image not loaded')
        const r = await api('assets:readFile', `${(await api('app:info')).dataDir}/library/${a.fileRel}`)
        bytes = r.bytes; name = r.fileName
      } else {
        const [p] = await api('dialog:openImages', false)
        if (!p) return
        const r = await api('assets:readFile', p); bytes = r.bytes; name = r.fileName
      }
      const { palette } = await processImage(bytes, name)
      if (!palette.length) throw new Error('No colours found (SVG images are not supported here)')
      setColors(palette.slice(0, 6)); setNames([])
      toast.success('Palette extracted', palette.slice(0, 6).join('  ').toUpperCase())
    } catch (e) { toast.error('Could not extract colours', (e as Error).message) }
  }
  /** One colour: replaces the selected swatch, else joins the board palette in its palette section. */
  const colorToBoard = (hex: string, name: string, i: number): void => {
    const st = useBoard.getState()
    if (st.scene.elements.some((e) => e.kind === 'swatch') || boardLayout(st.scene)?.palette) {
      const selected = st.scene.elements.find((e) => e.kind === 'swatch' && st.selection.includes(e.id))
      st.replaceScene(addPaletteColor(st.scene, { hex, name }, selected?.id), selected ? 'Replace colour' : 'Add colour')
      return
    }
    const el = makeSwatch(hex, { colorName: name, showHex }); st.add([{ ...el, x: 40 + i * 30, y: 40 }], 'Add swatch')
  }
  const addToBoard = (): void => {
    const st = useBoard.getState()
    // a board palette (or a template palette section) exists → the new palette replaces it in place
    const replaced = setPalette(st.scene, colors.map((c, i) => ({ hex: c, name: names[i] ?? '' })), { showHex })
    if (replaced !== st.scene) {
      st.replaceScene(replaced, 'Replace palette')
      st.select(replaced.elements.filter((e) => e.kind === 'swatch').map((e) => e.id))
      return
    }
    const scene = st.scene; const page = pageSizeMm(scene.orientation)
    const d = 22, gap = 9, total = colors.length * d + (colors.length - 1) * gap
    const groupId = nanoid(8)
    const els = colors.map((c, i) => makeSwatch(c, { x: (page.w - total) / 2 + i * (d + gap), y: 40, w: d, h: d, groupId, showHex, colorName: names[i] ?? '' }))
    useBoard.getState().commit('Add palette', (dr) => { dr.groups.push({ id: groupId, name: 'Palette' }); dr.elements.push(...els) })
    useBoard.getState().select(els.map((e) => e.id))
  }

  return (
    <div className="space-y-3 px-3 py-3" data-testid="palette-panel">
      <div className="flex flex-wrap gap-1.5">
        {colors.map((c, i) => (
          <div key={`${c}-${i}`} className="group relative">
            <Tip label={`${names[i] ? `${names[i]} · ` : ''}${c.toUpperCase()} — click to add to the board palette (replaces the selected swatch)`}>
              <button data-testid="palette-color" onClick={() => colorToBoard(c, names[i] ?? '', i)}
                className="grid size-10 place-items-center rounded-full border border-line text-[8px] font-semibold" style={{ background: c, color: isDark(c) ? '#fff' : '#000' }}>{c.slice(1).toUpperCase()}</button>
            </Tip>
            <button aria-label="Remove colour" onClick={() => { setColors(colors.filter((_, j) => j !== i)); setNames(names.filter((_, j) => j !== i)) }}
              className="absolute -right-1 -top-1 hidden size-4 place-items-center rounded-full bg-ink text-paper group-hover:grid"><X className="size-2.5" /></button>
          </div>
        ))}
      </div>
      <div className="flex gap-1.5">
        <Input data-testid="palette-input" className="h-8 font-mono text-[12px]" placeholder="#1F4D3A or 31,77,58" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addColor(input) }} />
        <Button size="iconSm" className="h-8 w-8" aria-label="Add colour" onClick={() => addColor(input)} data-testid="palette-add"><Plus /></Button>
        <Tip label="Eyedropper (pick from screen)"><Button size="iconSm" className="h-8 w-8" aria-label="Eyedropper" onClick={() => void eyedrop()}><Droplet /></Button></Tip>
        <Tip label="Extract from selected image (or choose a file)"><Button size="iconSm" className="h-8 w-8" aria-label="Extract from image" onClick={() => void extract()} data-testid="palette-extract"><ImageDown /></Button></Tip>
      </div>
      <Select className="h-8 text-[12px]" value="" aria-label="Theme presets" data-testid="palette-preset" onChange={(e) => { const t = THEME_DEFS.find((x) => x.name === e.target.value); if (t) { setColors(t.palette.map((p) => p.hex)); setNames(t.palette.map((p) => p.name)) } }}>
        <option value="">Theme preset…</option>{THEME_DEFS.map((t) => <option key={t.name}>{t.name}</option>)}
      </Select>
      {(saved.data?.length ?? 0) > 0 && (
        <div className="space-y-1">
          <div className="eyebrow">Saved palettes</div>
          {saved.data!.map((p) => (
            <div key={p.id} className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-paper-2">
              <button className="flex min-w-0 flex-1 items-center gap-2" onClick={() => { setColors(p.colors); setNames([]) }}>
                <span className="flex">{p.colors.map((c, i) => <span key={i} className="-ml-1 size-4 rounded-full border border-card first:ml-0" style={{ background: c }} />)}</span>
                <span className="truncate text-[12px]">{p.name}</span>
              </button>
              <button className="opacity-0 group-hover:opacity-100" aria-label="Delete palette" onClick={() => void api('palettes:delete', p.id).then(saved.reload)}><Trash2 className="size-3.5 text-ink-3" /></button>
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-1.5">
        <Button size="sm" variant="primary" className="flex-1" disabled={colors.length < 1} onClick={addToBoard} data-testid="palette-to-board">{swatches.length ? 'Replace board palette' : 'Add palette to board'}</Button>
        <Tip label="Save as custom palette"><Button size="sm" aria-label="Save palette" onClick={async () => {
          const name = await promptDialog({ title: 'Save palette', initial: 'My palette', confirmLabel: 'Save' }); if (name) { await api('palettes:save', { name, colors }); saved.reload(); toast.success('Palette saved') }
        }}><Save /></Button></Tip>
      </div>
      {colors.length > 0 && colors.length < 4 && <div className="text-[11px] text-ink-3">Tip: moodboards read best with 4–8 colours.</div>}
      <Switch checked={showHex} onChange={(v) => useBoard.getState().updateMany(swatches.map((s) => ({ id: s.id, patch: { showHex: v } })), 'HEX labels')} label="Show HEX labels on board" />
    </div>
  )
}
