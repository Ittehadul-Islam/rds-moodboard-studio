import { labelWidth, swatchFont } from '@shared/elements'
import { createContext, memo, useContext, useEffect, useRef } from 'react'
import { Circle, Ellipse, Group, Image as KImage, Line, Path, Rect, Text } from 'react-konva'
import type Konva from 'konva'
import type { BoardElement, ImageElement, OrnamentElement, ShapeElement, SwatchElement, TextElement } from '@shared/scene'
import { archPath, coverCrop } from '@shared/geometry'
import { ornamentByKey } from '@shared/ornaments'
import { withFallback } from '@shared/fonts'
import { TEMP_COLOR, type ColorTemp } from '@shared/lighting'
import { assetUrl, previewUrl } from '@shared/library'
import { useAssets } from '@renderer/stores/assetStore'
import { useImage } from '@renderer/lib/images'

/** Export renders use the original image files (D-19); the editor uses 1600 px previews. */
export const RenderCtx = createContext<{ full: boolean }>({ full: false })

/**
 * Bitmap-cache pixel ratio for element groups in the editor (0 = off, used by exports/presentation).
 * Each element is drawn once into its own bitmap, so dragging on a busy board only blits images (perf gate: >45 fps with 80 items).
 */
export const CacheCtx = createContext(0)
const timers = new WeakMap<Konva.Node, number>()
export function scheduleCache(g: Konva.Group | null | undefined, ratio: number, el: BoardElement): void {
  if (!g) return
  window.clearTimeout(timers.get(g))
  if (!ratio) { if (g.isCached()) g.clearCache(); return }
  timers.set(g, window.setTimeout(() => {
    if (!g.getStage()) return
    g.clearCache()
    const r = g.getClientRect({ skipTransform: true })
    if (r.width < 0.01 || r.height < 0.01) return
    const s = el.shadow?.enabled ? el.shadow.blur + Math.max(Math.abs(el.shadow.offsetX), Math.abs(el.shadow.offsetY)) + 1 : 0.5
    g.cache({ pixelRatio: Math.min(ratio, 24), offset: s })
    g.getLayer()?.batchDraw()
  }, 40))
}

export interface NodeHandlers {
  onMouseDown?: (e: Konva.KonvaEventObject<MouseEvent>, el: BoardElement) => void
  onDblClick?: (e: Konva.KonvaEventObject<MouseEvent>, el: BoardElement) => void
  onDragStart?: (e: Konva.KonvaEventObject<DragEvent>, el: BoardElement) => void
  onDragMove?: (e: Konva.KonvaEventObject<DragEvent>, el: BoardElement) => void
  onDragEnd?: (e: Konva.KonvaEventObject<DragEvent>, el: BoardElement) => void
  onTransformEnd?: (e: Konva.KonvaEventObject<Event>, el: BoardElement) => void
}

const fontStyleOf = (s: TextElement['fontStyle']): string => (s === 'bold' ? '600' : s === 'bold italic' ? 'italic 600' : s)

function shadowProps(el: BoardElement): Partial<Konva.ShapeConfig> {
  const s = el.shadow
  if (!s?.enabled) return {}
  return { shadowEnabled: true, shadowBlur: s.blur, shadowOffsetX: s.offsetX, shadowOffsetY: s.offsetY, shadowOpacity: s.opacity, shadowColor: s.color }
}

/** Clip function for masks (rect w/ radius, circle, arch). Coordinates are local mm. */
export function maskClip(el: ImageElement): ((ctx: Konva.Context) => void) | undefined {
  const { w, h, mask, radius } = el
  if (mask === 'circle') return (ctx) => { ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.closePath() }
  if (mask === 'arch') return (ctx) => { const r = Math.min(w / 2, h); ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, r); ctx.arc(w / 2, r, w / 2, Math.PI, 0); ctx.lineTo(w, h); ctx.closePath() }
  if (radius > 0 || mask === 'rect') return (ctx) => {
    const r = Math.min(radius, w / 2, h / 2)
    ctx.beginPath(); ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, h, r); ctx.arcTo(w, h, 0, h, r); ctx.arcTo(0, h, 0, 0, r); ctx.arcTo(0, 0, w, 0, r); ctx.closePath()
  }
  return undefined
}

const toCrop = (r: { x: number; y: number; w: number; h: number }): { x: number; y: number; width: number; height: number } => ({ x: r.x, y: r.y, width: r.w, height: r.h })

function ImageNode({ el }: { el: ImageElement }): React.JSX.Element {
  const asset = useAssets((s) => s.byId[el.assetId])
  const { full } = useContext(RenderCtx)
  const ratio = useContext(CacheCtx)
  const { img, status } = useImage(asset ? (full ? assetUrl(asset) : previewUrl(asset)) : null)
  const clipRef = useRef<Konva.Group>(null)
  useEffect(() => { scheduleCache(clipRef.current?.findAncestor('.element') as Konva.Group | undefined, ratio, el) }, [img, status, ratio, el])
  const clip = maskClip(el)
  const temp = el.meta.colorTemp as ColorTemp | ''
  return (
    <>
      {el.glow && temp ? (
        <Circle x={el.w / 2} y={el.h * 0.55} radius={Math.max(el.w, el.h) * 0.75} listening={false}
          fillRadialGradientStartPoint={{ x: 0, y: 0 }} fillRadialGradientEndPoint={{ x: 0, y: 0 }} fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={Math.max(el.w, el.h) * 0.75} fillRadialGradientColorStops={[0, `${TEMP_COLOR[temp]}cc`, 0.5, `${TEMP_COLOR[temp]}44`, 1, `${TEMP_COLOR[temp]}00`]} />
      ) : null}
      <Group ref={clipRef} clipFunc={clip}>
        {img ? (
          <KImage image={img} width={el.w} height={el.h} crop={toCrop(coverCrop(img.naturalWidth, img.naturalHeight, el.w, el.h, el.crop))} perfectDrawEnabled={false} {...shadowProps(el)} />
        ) : (
          <>
            <Rect name={status === 'loading' ? 'img-pending' : undefined} width={el.w} height={el.h} fill={status === 'error' ? '#efe6e3' : '#eee7dd'} stroke={status === 'error' ? '#a4392c' : '#d9cfc2'} strokeWidth={0.4} dash={status === 'error' ? [2, 1.5] : undefined} />
            {status === 'error' ? <Text width={el.w} height={el.h} align="center" verticalAlign="middle" text={`Missing image\n${el.name}`} fontSize={Math.min(4, el.w / 10)} fill="#a4392c" fontFamily={withFallback('Montserrat')} /> : null}
          </>
        )}
      </Group>
      {temp ? (
        <Group x={el.w - 17} y={1.5} listening={false}>
          <Rect width={15.5} height={5} cornerRadius={2.5} fill={TEMP_COLOR[temp]} stroke="#00000022" strokeWidth={0.2} />
          <Text width={15.5} height={5} align="center" verticalAlign="middle" text={temp} fontSize={2.6} fontStyle="600" fill="#3b2a14" fontFamily="Montserrat" />
        </Group>
      ) : null}
      {el.label.visible ? (
        <Text name="label" y={el.h + 1.4} x={(el.w - labelWidth(el.w, el.label.width)) / 2} width={labelWidth(el.w, el.label.width)} align="center" listening={false} text={el.label.uppercase ? el.name.toUpperCase() : el.name}
          fontSize={el.label.fontSize} fill={el.label.color} fontFamily={withFallback(el.label.fontFamily)} letterSpacing={el.label.fontSize * 0.08} wrap="word" ellipsis />
      ) : null}
    </>
  )
}

function TextNode({ el }: { el: TextElement }): React.JSX.Element {
  return <Text name="text" width={el.w} height={el.h} text={el.text} fontFamily={withFallback(el.fontFamily)} fontSize={el.fontSize} fontStyle={fontStyleOf(el.fontStyle)}
    align={el.align} fill={el.color} letterSpacing={el.letterSpacing} lineHeight={el.lineHeight} wrap="word" {...shadowProps(el)} />
}

function ShapeNode({ el }: { el: ShapeElement }): React.JSX.Element {
  const p = { fill: el.fill || undefined, stroke: el.stroke || undefined, strokeWidth: el.strokeWidth, ...shadowProps(el) }
  if (el.shape === 'ellipse') return <Ellipse x={el.w / 2} y={el.h / 2} radiusX={el.w / 2} radiusY={el.h / 2} {...p} />
  if (el.shape === 'line') return <><Rect width={el.w} height={Math.max(el.h, 2)} y={-Math.max(el.h, 2) / 2 + el.h / 2} fill="transparent" /><Line points={[0, el.h / 2, el.w, el.h / 2]} stroke={el.fill} strokeWidth={el.h} {...shadowProps(el)} /></>
  if (el.shape === 'arch') return <Path data={archPath(el.w, el.h)} {...p} />
  return <Rect width={el.w} height={el.h} cornerRadius={el.radius} {...p} />
}

function SwatchNode({ el }: { el: SwatchElement }): React.JSX.Element {
  const label = [el.showName ? el.colorName : '', el.showHex ? el.color.toUpperCase() : ''].filter(Boolean).join('\n')
  return (
    <>
      {el.shape === 'circle'
        ? <Ellipse x={el.w / 2} y={el.h / 2} radiusX={el.w / 2} radiusY={el.h / 2} fill={el.color} stroke="#00000018" strokeWidth={0.25} {...shadowProps(el)} />
        : <Rect width={el.w} height={el.h} fill={el.color} stroke="#00000018" strokeWidth={0.25} {...shadowProps(el)} />}
      {label ? <Text name="label" y={el.h + 1.6} x={-4} width={el.w + 8} align="center" text={label} fontSize={swatchFont(el.w)} lineHeight={1.35} letterSpacing={0.15} fill="#4a4038" fontFamily="Montserrat" listening={false} /> : null}
    </>
  )
}

function OrnamentNode({ el }: { el: OrnamentElement }): React.JSX.Element {
  const o = ornamentByKey(el.ornament)
  const sx = el.w / o.vb[0], sy = el.h / o.vb[1]
  return (
    <>
      <Rect width={el.w} height={el.h} fill="transparent" />
      <Path data={o.d} scaleX={sx} scaleY={sy} stroke={o.stroke ? el.color : undefined} fill={o.stroke ? undefined : el.color}
        strokeWidth={o.stroke ? 1.2 : 0} strokeScaleEnabled={false} lineCap="round" lineJoin="round" {...shadowProps(el)} />
    </>
  )
}

/** One element = one Konva Group named by element id (used by Transformer, exports, E2E). */
export const ElementNode = memo(function ElementNode({ el, draggable, h }: { el: BoardElement; draggable: boolean; h?: NodeHandlers }): React.JSX.Element | null {
  const ratio = useContext(CacheCtx)
  const ref = useRef<Konva.Group>(null)
  useEffect(() => { scheduleCache(ref.current, ratio, el) }, [el, ratio])
  if (el.hidden) return null
  return (
    <Group ref={ref} id={el.id} name="element" x={el.x} y={el.y} rotation={el.rotation} opacity={el.opacity} draggable={draggable}
      onMouseDown={h?.onMouseDown ? (e) => h.onMouseDown!(e, el) : undefined}
      onTap={h?.onMouseDown ? (e) => h.onMouseDown!(e as unknown as Konva.KonvaEventObject<MouseEvent>, el) : undefined}
      onDblClick={h?.onDblClick ? (e) => h.onDblClick!(e, el) : undefined}
      onDragStart={h?.onDragStart ? (e) => h.onDragStart!(e, el) : undefined}
      onDragMove={h?.onDragMove ? (e) => h.onDragMove!(e, el) : undefined}
      onDragEnd={h?.onDragEnd ? (e) => h.onDragEnd!(e, el) : undefined}
      onTransformEnd={h?.onTransformEnd ? (e) => h.onTransformEnd!(e, el) : undefined}>
      {el.kind === 'image' && <ImageNode el={el} />}
      {el.kind === 'text' && <TextNode el={el} />}
      {el.kind === 'shape' && <ShapeNode el={el} />}
      {el.kind === 'swatch' && <SwatchNode el={el} />}
      {el.kind === 'ornament' && <OrnamentNode el={el} />}
    </Group>
  )
})

