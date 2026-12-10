import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, AlignLeft, AlignCenter, AlignRight, Lock, Unlock, Group, Ungroup, Replace } from 'lucide-react'
import type { BoardElement, ImageElement, Shadow, TextElement } from '@shared/scene'
import { SEGMENTS, SEGMENT_LABEL } from '@shared/scene'
import { FONT_FAMILIES } from '@shared/fonts'
import { COLOR_TEMPS, TEMP_LABEL } from '@shared/lighting'
import { cropFromZoomPan } from '@shared/geometry'
import { useBoard } from '@renderer/stores/boardStore'
import { useView } from '@renderer/stores/viewStore'
import { useAssets } from '@renderer/stores/assetStore'
import { Input, Select, Textarea } from '@renderer/components/ui/input'
import { Button } from '@renderer/components/ui/button'
import { Switch, Tip } from '@renderer/components/ui/misc'
import { ColorField, NumField, Row, Section, Seg, SliderField } from './fields'
import { useState } from 'react'
import { TitleBlockSection } from '@renderer/features/brand/TitleBlockSection'
import { applyBrandToBoard } from '@renderer/features/brand/brandStore'
import { isBrandElement } from '@shared/brand'
import { editorExtensions } from './extensions'

const DEFAULT_SHADOW: Shadow = { enabled: true, blur: 6, offsetX: 1.5, offsetY: 2.5, opacity: 0.25, color: '#000000' }

export function PropertiesPanel(): React.JSX.Element {
  const selection = useBoard((s) => s.selection)
  const elements = useBoard((s) => s.scene.elements)
  const sel = elements.filter((e) => selection.includes(e.id))
  if (sel.length === 0) return <PageProps />
  if (sel.length > 1) return <MultiProps els={sel} />
  return <SingleProps el={sel[0]!} key={sel[0]!.id} />
}

function PageProps(): React.JSX.Element {
  const { scene, setOrientation, setBackground } = useBoard()
  const { showGrid, snapEnabled, set } = useView()
  return (
    <>
      <Section title="Page · A3">
        <Row label="Orientation"><Seg value={scene.orientation} onChange={(o) => { setOrientation(o); if (useBoard.getState().scene.elements.some(isBrandElement)) void applyBrandToBoard() }} options={[{ v: 'portrait', label: 'Portrait' }, { v: 'landscape', label: 'Landscape' }]} /></Row>
        <Row label="Background"><ColorField value={scene.background} onChange={setBackground} testId="page-bg" /></Row>
      </Section>
      <Section title="Guides">
        <Switch checked={showGrid} onChange={(v) => set({ showGrid: v })} label="Show grid (10 mm) and snap to 5 mm" />
        <Switch checked={snapEnabled} onChange={(v) => set({ snapEnabled: v })} label="Smart guides & snapping" />
      </Section>
      <TitleBlockSection />
      <div className="px-4 py-6 text-[12px] leading-relaxed text-ink-3">Select an element to edit it. Drag items from the left panel onto the page, or use a template.</div>
    </>
  )
}

function AlignBar(): React.JSX.Element {
  const { alignSel, distributeSel, selection } = useBoard()
  const btn = (label: string, icon: React.ReactNode, f: () => void, disabled = false): React.JSX.Element => (
    <Tip label={label} key={label}><Button size="iconSm" variant="ghost" aria-label={label} disabled={disabled} onClick={f}>{icon}</Button></Tip>
  )
  return (
    <div className="flex flex-wrap gap-0.5" data-testid="align-bar">
      {btn('Align left', <AlignStartVertical />, () => alignSel('left'))}
      {btn('Align centre', <AlignCenterVertical />, () => alignSel('hcenter'))}
      {btn('Align right', <AlignEndVertical />, () => alignSel('right'))}
      {btn('Align top', <AlignStartHorizontal />, () => alignSel('top'))}
      {btn('Align middle', <AlignCenterHorizontal />, () => alignSel('vcenter'))}
      {btn('Align bottom', <AlignEndHorizontal />, () => alignSel('bottom'))}
      {btn('Distribute horizontally', <AlignHorizontalSpaceAround />, () => distributeSel('h'), selection.length < 3)}
      {btn('Distribute vertically', <AlignVerticalSpaceAround />, () => distributeSel('v'), selection.length < 3)}
    </div>
  )
}

function MultiProps({ els }: { els: BoardElement[] }): React.JSX.Element {
  const { group, ungroup, toggleLock, updateMany } = useBoard()
  const grouped = els.every((e) => e.groupId && e.groupId === els[0]!.groupId)
  return (
    <>
      <Section title={`${els.length} selected`}><AlignBar /></Section>
      <Section title="Arrange">
        <div className="flex gap-2">
          {grouped ? <Button size="sm" onClick={ungroup}><Ungroup />Ungroup</Button> : <Button size="sm" onClick={group} data-testid="group-btn"><Group />Group</Button>}
          <Button size="sm" onClick={() => toggleLock()}>{els.every((e) => e.locked) ? <><Unlock />Unlock</> : <><Lock />Lock</>}</Button>
        </div>
        <Row label="Opacity"><SliderField value={els[0]!.opacity} onChange={(v) => updateMany(els.map((e) => ({ id: e.id, patch: { opacity: v } })), 'Opacity', 'opacity-multi')} /></Row>
      </Section>
    </>
  )
}

function SingleProps({ el }: { el: BoardElement }): React.JSX.Element {
  const { update, toggleLock } = useBoard()
  const u = (patch: Partial<BoardElement>, key?: string): void => update(el.id, patch, key)
  return (
    <div data-testid="props-single">
      <Section title={el.kind === 'image' ? SEGMENT_LABEL[el.segment] : el.kind} right={
        <Button size="iconSm" variant="ghost" aria-label={el.locked ? 'Unlock' : 'Lock'} onClick={() => toggleLock([el.id])}>{el.locked ? <Lock /> : <Unlock />}</Button>}>
        <Input data-testid="prop-name" className="h-8" value={el.name} onChange={(e) => u({ name: e.target.value }, 'name')} />
        {el.kind === 'image' && editorExtensions.replaceElement && (
          <Tip label="Swap this item for another from the library — it keeps its place, size and label">
            <Button size="sm" className="w-full" data-testid="element-replace" disabled={el.locked} onClick={() => editorExtensions.replaceElement?.(el.id)}><Replace />Replace with…</Button>
          </Tip>
        )}
        <Row label="Layer group"><Select className="h-7 text-[12px]" value={el.segment} onChange={(e) => u({ segment: e.target.value as BoardElement['segment'] })}>{SEGMENTS.map((s) => <option key={s} value={s}>{SEGMENT_LABEL[s]}</option>)}</Select></Row>
      </Section>
      <Section title="Position & size">
        <AlignBar />
        <div className="grid grid-cols-2 gap-1.5">
          <NumField label="X" value={el.x} onChange={(x) => u({ x })} suffix="mm" testId="prop-x" />
          <NumField label="Y" value={el.y} onChange={(y) => u({ y })} suffix="mm" testId="prop-y" />
          <NumField label="W" value={el.w} min={1} onChange={(w) => u({ w })} suffix="mm" testId="prop-w" />
          <NumField label="H" value={el.h} min={0.5} onChange={(h) => u({ h })} suffix="mm" testId="prop-h" />
          <NumField label="↻" value={el.rotation} onChange={(rotation) => u({ rotation })} suffix="°" testId="prop-rot" />
        </div>
        <Row label="Opacity"><SliderField testId="prop-opacity" value={el.opacity} onChange={(opacity) => u({ opacity }, 'opacity')} /><span className="w-9 text-right text-[11px] tabular-nums text-ink-3">{Math.round(el.opacity * 100)}%</span></Row>
      </Section>
      {el.kind === 'image' && <ImageProps el={el} />}
      {el.kind === 'text' && <TextProps el={el} />}
      {el.kind === 'shape' && (
        <Section title="Shape">
          <Row label="Fill"><ColorField value={el.fill} onChange={(fill) => u({ fill } as Partial<BoardElement>, 'fill')} /></Row>
          {el.shape !== 'line' && <Row label="Stroke"><ColorField value={el.stroke || '#000000'} onChange={(stroke) => u({ stroke } as Partial<BoardElement>, 'stroke')} /><NumField value={el.strokeWidth} min={0} step={0.1} onChange={(strokeWidth) => u({ strokeWidth } as Partial<BoardElement>)} /></Row>}
          {el.shape === 'rect' && <Row label="Corners"><NumField value={el.radius} min={0} onChange={(radius) => u({ radius } as Partial<BoardElement>)} suffix="mm" /></Row>}
        </Section>
      )}
      {el.kind === 'swatch' && (
        <Section title="Swatch">
          <Row label="Colour"><ColorField testId="swatch-color" value={el.color} onChange={(color) => u({ color, name: color.toUpperCase() } as Partial<BoardElement>, 'swatch')} /></Row>
          <Row label="Name"><Input className="h-7" value={el.colorName} placeholder="e.g. Deep Green" onChange={(e) => u({ colorName: e.target.value } as Partial<BoardElement>, 'cname')} /></Row>
          <Row label="Shape"><Seg value={el.shape} onChange={(shape) => u({ shape } as Partial<BoardElement>)} options={[{ v: 'circle', label: 'Circle' }, { v: 'rect', label: 'Square' }]} /></Row>
          <Switch checked={el.showHex} onChange={(showHex) => u({ showHex } as Partial<BoardElement>)} label="Show HEX label" />
        </Section>
      )}
      {el.kind === 'ornament' && <Section title="Ornament"><Row label="Colour"><ColorField value={el.color} onChange={(color) => u({ color } as Partial<BoardElement>, 'orn')} /></Row></Section>}
      <EffectsProps el={el} />
    </div>
  )
}

function EffectsProps({ el }: { el: BoardElement }): React.JSX.Element {
  const update = useBoard((s) => s.update)
  const sh = el.shadow
  return (
    <Section title="Shadow" right={<Switch checked={!!sh?.enabled} onChange={(v) => update(el.id, { shadow: v ? (sh ? { ...sh, enabled: true } : DEFAULT_SHADOW) : sh ? { ...sh, enabled: false } : null })} />}>
      {sh?.enabled ? (
        <>
          <Row label="Blur"><SliderField value={sh.blur} min={0} max={30} step={0.5} onChange={(blur) => update(el.id, { shadow: { ...sh, blur } }, 'sh')} /></Row>
          <Row label="Offset"><NumField label="X" value={sh.offsetX} step={0.5} onChange={(offsetX) => update(el.id, { shadow: { ...sh, offsetX } })} /><NumField label="Y" value={sh.offsetY} step={0.5} onChange={(offsetY) => update(el.id, { shadow: { ...sh, offsetY } })} /></Row>
          <Row label="Opacity"><SliderField value={sh.opacity} onChange={(opacity) => update(el.id, { shadow: { ...sh, opacity } }, 'sh')} /></Row>
          <Row label="Colour"><ColorField value={sh.color} onChange={(color) => update(el.id, { shadow: { ...sh, color } }, 'sh')} /></Row>
        </>
      ) : null}
    </Section>
  )
}

function ImageProps({ el }: { el: ImageElement }): React.JSX.Element {
  const update = useBoard((s) => s.update)
  const asset = useAssets((s) => s.byId[el.assetId])
  const [zp, setZp] = useState({ zoom: 1, panX: 0, panY: 0 })
  const u = (patch: Partial<ImageElement>, key?: string): void => update(el.id, patch, key)
  const applyCrop = (n: typeof zp): void => {
    setZp(n)
    if (!asset) return
    u({ crop: n.zoom === 1 && n.panX === 0 && n.panY === 0 ? null : cropFromZoomPan(asset.width, asset.height, el.w, el.h, n.zoom, n.panX, n.panY) }, 'crop')
  }
  const meta = (k: keyof ImageElement['meta'], v: string): void => u({ meta: { ...el.meta, [k]: v } }, `meta-${k}`)
  return (
    <>
      <Section title="Mask & crop">
        <Row label="Mask"><Seg value={el.mask} onChange={(mask) => u({ mask })} options={[{ v: 'none', label: 'None' }, { v: 'rect', label: 'Rect' }, { v: 'circle', label: 'Circle' }, { v: 'arch', label: 'Arch' }]} /></Row>
        {(el.mask === 'none' || el.mask === 'rect') && <Row label="Corners"><NumField value={el.radius} min={0} onChange={(radius) => u({ radius })} suffix="mm" testId="prop-radius" /></Row>}
        <Row label="Crop zoom"><SliderField testId="crop-zoom" value={zp.zoom} min={1} max={4} step={0.05} onChange={(zoom) => applyCrop({ ...zp, zoom })} /></Row>
        <Row label="Pan X"><SliderField value={zp.panX} min={-1} max={1} onChange={(panX) => applyCrop({ ...zp, panX })} /></Row>
        <Row label="Pan Y"><SliderField value={zp.panY} min={-1} max={1} onChange={(panY) => applyCrop({ ...zp, panY })} /></Row>
        {el.crop ? <Button size="sm" variant="ghost" onClick={() => applyCrop({ zoom: 1, panX: 0, panY: 0 })}>Reset crop</Button> : null}
      </Section>
      <Section title="Item details" right={<Switch checked={el.label.visible} onChange={(visible) => u({ label: { ...el.label, visible } })} label="Label" />}>
        <Row label="Code"><Input className="h-7" value={el.meta.code} onChange={(e) => meta('code', e.target.value)} data-testid="meta-code" /></Row>
        <Row label="Supplier"><Input className="h-7" value={el.meta.supplier} onChange={(e) => meta('supplier', e.target.value)} /></Row>
        <Row label="Finish"><Input className="h-7" value={el.meta.finish} onChange={(e) => meta('finish', e.target.value)} /></Row>
        <Row label="Notes"><Textarea className="min-h-12 text-[12px]" value={el.meta.notes} onChange={(e) => meta('notes', e.target.value)} /></Row>
        {el.segment === 'lighting' && (
          <>
            <Row label="Colour temp"><Select className="h-7 text-[12px]" value={el.meta.colorTemp} data-testid="meta-colortemp" onChange={(e) => meta('colorTemp', e.target.value)}>
              <option value="">—</option>{COLOR_TEMPS.map((t) => <option key={t} value={t}>{t} · {TEMP_LABEL[t]}</option>)}</Select></Row>
            <Switch checked={el.glow} onChange={(glow) => u({ glow })} label="Warm-glow preview" />
          </>
        )}
        {el.label.visible && <Row label="Label size"><NumField value={el.label.fontSize} step={0.1} min={1.5} max={8} onChange={(fontSize) => u({ label: { ...el.label, fontSize } })} suffix="mm" /></Row>}
      </Section>
    </>
  )
}

function TextProps({ el }: { el: TextElement }): React.JSX.Element {
  const update = useBoard((s) => s.update)
  const u = (patch: Partial<TextElement>, key?: string): void => update(el.id, patch, key)
  return (
    <Section title="Text">
      <Textarea data-testid="prop-text" className="min-h-14 text-[12.5px]" value={el.text} onChange={(e) => u({ text: e.target.value, name: e.target.value.split('\n')[0]!.slice(0, 40) || 'Text' }, 'text')} />
      <Row label="Font"><Select className="h-7 text-[12px]" value={el.fontFamily} data-testid="prop-font" onChange={(e) => u({ fontFamily: e.target.value })} style={{ fontFamily: el.fontFamily }}>
        {FONT_FAMILIES.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}</Select></Row>
      <Row label="Size"><NumField value={el.fontSize} step={0.5} min={1} onChange={(fontSize) => u({ fontSize })} suffix="mm" testId="prop-fontsize" /><span className="text-[10.5px] text-ink-3">≈{Math.round(el.fontSize * 2.835)}pt</span></Row>
      <Row label="Style"><Seg value={el.fontStyle} onChange={(fontStyle) => u({ fontStyle })} options={[{ v: 'normal', label: 'Aa' }, { v: 'bold', label: <b>B</b> }, { v: 'italic', label: <i>I</i> }, { v: 'bold italic', label: <b><i>BI</i></b> }]} /></Row>
      <Row label="Align"><Seg value={el.align} onChange={(align) => u({ align })} options={[{ v: 'left', label: <AlignLeft /> }, { v: 'center', label: <AlignCenter /> }, { v: 'right', label: <AlignRight /> }]} /></Row>
      <Row label="Colour"><ColorField value={el.color} onChange={(color) => u({ color }, 'tcolor')} /></Row>
      <Row label="Tracking"><NumField value={el.letterSpacing} step={0.1} onChange={(letterSpacing) => u({ letterSpacing })} suffix="mm" /></Row>
      <Row label="Line height"><NumField value={el.lineHeight} step={0.05} min={0.6} onChange={(lineHeight) => u({ lineHeight })} /></Row>
    </Section>
  )
}
