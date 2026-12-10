import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Layer, Line, Rect, Stage, Transformer } from 'react-konva'
import type Konva from 'konva'
import { create } from 'zustand'
import type { BoardElement } from '@shared/scene'
import { pageSizeMm } from '@shared/units'
import { rotatedBounds, snap, type Guide, type Rect as R } from '@shared/geometry'
import { useBoard } from '@renderer/stores/boardStore'
import { BASE_PX_PER_MM, useView } from '@renderer/stores/viewStore'
import { CacheCtx, ElementNode, type NodeHandlers } from './nodes'
import { TextEditorOverlay } from './TextEditorOverlay'

export interface CanvasHandle {
  stage: () => Konva.Stage | null
  fit: () => void
  /** JPEG data URL of the page only (no UI), `width` px wide. */
  snapshot: (width: number, mime?: 'image/jpeg' | 'image/png') => string | null
  /** Convert a client (screen) point to page mm. */
  clientToPage: (cx: number, cy: number) => { x: number; y: number }
}

const SNAP_PX = 6

/** Smart guides live in their own tiny store so a drag never re-renders the canvas tree. */
const useGuides = create<{ guides: Guide[]; set: (g: Guide[]) => void }>((set, get) => ({
  guides: [],
  set: (g) => { const cur = get().guides; if (g.length === cur.length && g.every((x, i) => x.pos === cur[i]!.pos && x.orientation === cur[i]!.orientation && x.from === cur[i]!.from && x.to === cur[i]!.to)) return; set({ guides: g }) }
}))
function Guides(): React.JSX.Element {
  const guides = useGuides((s) => s.guides)
  return <>{guides.map((g, i) => <Line key={`g${i}`} listening={false} stroke="#e0457b" strokeWidth={1} strokeScaleEnabled={false} dash={[4, 3]}
    points={g.orientation === 'v' ? [g.pos, g.from - 4, g.pos, g.to + 4] : [g.from - 4, g.pos, g.to + 4, g.pos]} />)}</>
}

export const CanvasView = forwardRef<CanvasHandle, { onContextMenuTarget?: () => void }>(function CanvasView(_props, ref) {
  const wrap = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const trRef = useRef<Konva.Transformer>(null)
  const uiLayer = useRef<Konva.Layer>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [marquee, setMarquee] = useState<R | null>(null)
  const marqueeStart = useRef<{ x: number; y: number } | null>(null)

  const scene = useBoard((s) => s.scene)
  const selection = useBoard((s) => s.selection)
  const { zoom, panX, panY, showGrid, editingTextId } = useView()
  const k = BASE_PX_PER_MM * zoom
  // re-rasterise element caches only once zooming settles
  const [cacheRatio, setCacheRatio] = useState(0)
  useEffect(() => { const t = window.setTimeout(() => setCacheRatio(k * (window.devicePixelRatio || 1)), 250); return () => window.clearTimeout(t) }, [k])
  const page = pageSizeMm(scene.orientation)

  // ---- sizing / fit ----
  useEffect(() => {
    const el = wrap.current; if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el); setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])
  const fit = useCallback(() => {
    const el = wrap.current; if (!el) return
    const pad = 48
    const z = Math.min((el.clientWidth - pad * 2) / (page.w * BASE_PX_PER_MM), (el.clientHeight - pad * 2) / (page.h * BASE_PX_PER_MM))
    const kk = BASE_PX_PER_MM * z
    useView.getState().set({ zoom: z, panX: (el.clientWidth - page.w * kk) / 2, panY: (el.clientHeight - page.h * kk) / 2 })
  }, [page.w, page.h])
  useEffect(() => { fit() }, [fit])

  // ---- transformer follows selection (locked items excluded) ----
  useEffect(() => {
    const st = stageRef.current, tr = trRef.current; if (!st || !tr) return
    const nodes = selection.map((id) => scene.elements.find((e) => e.id === id)).filter((e): e is BoardElement => !!e && !e.locked && !e.hidden)
      .map((e) => st.findOne(`#${e.id}`)).filter((n): n is Konva.Node => !!n)
    tr.nodes(editingTextId ? [] : nodes)
    const only = nodes.length === 1 ? scene.elements.find((e) => e.id === nodes[0]!.id()) : undefined
    tr.keepRatio(!!only && (only.kind === 'swatch' || only.kind === 'image' || only.kind === 'ornament'))
    tr.enabledAnchors(only?.kind === 'text' ? ['middle-left', 'middle-right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'] : undefined as unknown as string[])
    tr.getLayer()?.batchDraw()
  }, [selection, scene.elements, editingTextId])

  // ---- wheel: ctrl = zoom at cursor, else pan ----
  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>): void => {
    e.evt.preventDefault()
    const v = useView.getState()
    if (e.evt.ctrlKey || e.evt.metaKey) {
      const p = stageRef.current!.getPointerPosition()!
      v.setZoom(v.zoom * (e.evt.deltaY < 0 ? 1.1 : 1 / 1.1), p)
    } else v.setPan(v.panX - (e.evt.shiftKey ? e.evt.deltaY : e.evt.deltaX), v.panY - (e.evt.shiftKey ? 0 : e.evt.deltaY))
  }

  const toPage = (pt: { x: number; y: number }): { x: number; y: number } => ({ x: (pt.x - panX) / k, y: (pt.y - panY) / k })

  // ---- selection / marquee ----
  const onStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (e.evt.button !== 0) return
    const t = e.target
    const onEmpty = t === t.getStage() || t.name() === 'page'
    if (!onEmpty) return
    if (!(e.evt.shiftKey || e.evt.ctrlKey)) useBoard.getState().select([])
    const p = toPage(stageRef.current!.getPointerPosition()!)
    marqueeStart.current = p
    setMarquee({ x: p.x, y: p.y, w: 0, h: 0 })
  }
  const onStageMouseMove = (): void => {
    if (!marqueeStart.current) return
    const p = toPage(stageRef.current!.getPointerPosition()!), s = marqueeStart.current
    setMarquee({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) })
  }
  const onStageMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    const m = marquee
    marqueeStart.current = null; setMarquee(null)
    if (!m || (m.w < 1 && m.h < 1)) return
    const hits = scene.elements.filter((el) => {
      if (el.hidden || el.locked) return false
      const b = rotatedBounds(el)
      return b.x < m.x + m.w && b.x + b.w > m.x && b.y < m.y + m.h && b.y + b.h > m.y
    }).map((el) => el.id)
    useBoard.getState().select(hits, e.evt.shiftKey || e.evt.ctrlKey)
  }

  // ---- element handlers ----
  const dragOrigin = useRef<Map<string, { x: number; y: number }>>(new Map())
  const dragCtx = useRef<{ moving: { el: BoardElement; node: Konva.Node | undefined }[]; targets: { x: number; y: number; w: number; h: number }[] } | null>(null)
  const handlers: NodeHandlers = useMemo(() => ({
    onMouseDown: (e, el) => {
      if (e.evt.button === 2) { if (!useBoard.getState().selection.includes(el.id)) useBoard.getState().select([el.id]); return }
      const st = useBoard.getState()
      if (e.evt.shiftKey || e.evt.ctrlKey) st.select([el.id], true)
      else if (!st.selection.includes(el.id)) st.select([el.id])
    },
    onDblClick: (_e, el) => { if (el.kind === 'text' && !el.locked) useView.getState().set({ editingTextId: el.id }) },
    onDragStart: (_e, el) => {
      dragOrigin.current.clear()
      for (const n of trRef.current?.nodes() ?? []) dragOrigin.current.set(n.id(), { x: n.x(), y: n.y() })
      // snapping targets and moving nodes are fixed for the whole drag → computed once, not on every mouse move
      const sc = useBoard.getState().scene
      const sel = new Set([...useBoard.getState().selection, el.id])
      const moving = sc.elements.filter((x) => sel.has(x.id)).map((x) => ({ el: x, node: stageRef.current!.findOne(`#${x.id}`) }))
      dragCtx.current = { moving, targets: [{ x: 0, y: 0, ...pageSizeMm(sc.orientation) }, ...sc.elements.filter((x) => !sel.has(x.id) && !x.hidden).map(rotatedBounds)] }
    },
    onDragMove: (e) => {
      if (!useView.getState().snapEnabled || !dragCtx.current) return useGuides.getState().set([])
      const node = e.target
      const bx = dragCtx.current.moving.map(({ el: x, node: n }) => rotatedBounds({ ...x, x: n?.x() ?? x.x, y: n?.y() ?? x.y }))
      const box = { x: Math.min(...bx.map((b) => b.x)), y: Math.min(...bx.map((b) => b.y)), w: 0, h: 0 }
      box.w = Math.max(...bx.map((b) => b.x + b.w)) - box.x; box.h = Math.max(...bx.map((b) => b.y + b.h)) - box.y
      const r = snap(box, dragCtx.current.targets, SNAP_PX / (BASE_PX_PER_MM * useView.getState().zoom), useView.getState().showGrid ? 5 : 0)
      if (r.dx || r.dy) node.position({ x: node.x() + r.dx, y: node.y() + r.dy })
      useGuides.getState().set(r.guides)
    },
    onDragEnd: (_e, el) => {
      dragCtx.current = null
      useGuides.getState().set([])
      const st = useBoard.getState()
      const ids = new Set([...(trRef.current?.nodes().map((n) => n.id()) ?? []), el.id])
      const patches = [...ids].map((id) => { const n = stageRef.current!.findOne(`#${id}`)!; return { id, patch: { x: n.x(), y: n.y() } } })
      st.updateMany(patches, 'Move')
    },
    onTransformEnd: (e, el) => {
      const n = e.target
      const sx = n.scaleX(), sy = n.scaleY()
      n.scale({ x: 1, y: 1 })
      const patch: Partial<BoardElement> = { x: n.x(), y: n.y(), rotation: n.rotation(), w: Math.max(1, el.w * sx), h: Math.max(0.5, el.h * sy) }
      if (el.kind === 'text' && Math.abs(sy - 1) > 0.001 && Math.abs(sx - sy) < 0.001) (patch as Partial<typeof el>).fontSize = el.fontSize * sy
      useBoard.getState().update(el.id, patch)
    }
  }), [])

  // ---- imperative API ----
  useImperativeHandle(ref, () => ({
    stage: () => stageRef.current,
    fit,
    snapshot: (width, mime = 'image/jpeg') => {
      const st = stageRef.current; if (!st) return null
      uiLayer.current?.hide()
      const v = useView.getState(); const kk = BASE_PX_PER_MM * v.zoom
      const url = st.toDataURL({ x: v.panX, y: v.panY, width: page.w * kk, height: page.h * kk, pixelRatio: width / (page.w * kk), mimeType: mime, quality: 0.82 })
      uiLayer.current?.show()
      return url
    },
    clientToPage: (cx, cy) => {
      const r = wrap.current!.getBoundingClientRect(); const v = useView.getState(); const kk = BASE_PX_PER_MM * v.zoom
      return { x: (cx - r.left - v.panX) / kk, y: (cy - r.top - v.panY) / kk }
    }
  }), [fit, page.w, page.h])

  const gridLines = useMemo(() => {
    if (!showGrid) return []
    const lines: number[][] = []
    for (let x = 10; x < page.w; x += 10) lines.push([x, 0, x, page.h])
    for (let y = 10; y < page.h; y += 10) lines.push([0, y, page.w, y])
    return lines
  }, [showGrid, page.w, page.h])

  const editing = editingTextId ? scene.elements.find((e) => e.id === editingTextId) : undefined

  return (
    <div ref={wrap} className="relative size-full overflow-hidden bg-paper-2 dark:bg-[#121110]" data-testid="canvas-wrap">
      <Stage ref={stageRef} width={size.w} height={size.h} onWheel={onWheel}
        onMouseDown={onStageMouseDown} onMouseMove={onStageMouseMove} onMouseUp={onStageMouseUp}>
        <Layer x={panX} y={panY} scaleX={k} scaleY={k} listening={false}>
          <Rect width={page.w} height={page.h} fill={scene.background} shadowColor="#000" shadowBlur={24 / k} shadowOpacity={0.18} shadowOffsetY={4 / k} />
        </Layer>
        <Layer x={panX} y={panY} scaleX={k} scaleY={k} clipX={0} clipY={0} clipWidth={page.w} clipHeight={page.h} name="content">
          <Rect name="page" width={page.w} height={page.h} fill="transparent" />
          <CacheCtx.Provider value={cacheRatio}>
            {scene.elements.map((el) => <ElementNode key={el.id} el={el} draggable={!el.locked && editingTextId !== el.id} h={handlers} />)}
          </CacheCtx.Provider>
        </Layer>
        <Layer ref={uiLayer} x={panX} y={panY} scaleX={k} scaleY={k}>
          {gridLines.map((p, i) => <Line key={i} points={p} stroke="#a8834f" opacity={0.25} strokeWidth={1} strokeScaleEnabled={false} listening={false} />)}
          <Guides />
          {marquee ? <Rect {...{ x: marquee.x, y: marquee.y, width: marquee.w, height: marquee.h }} fill="#a8834f22" stroke="#a8834f" strokeWidth={1} strokeScaleEnabled={false} listening={false} /> : null}
          <Transformer ref={trRef} rotateEnabled flipEnabled={false} anchorSize={8} anchorCornerRadius={2} borderStroke="#a8834f" anchorStroke="#a8834f"
            anchorFill="#fffdf9" rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]} rotationSnapTolerance={4} ignoreStroke
            boundBoxFunc={(o, n) => (n.width < 4 || n.height < 2 ? o : n)} />
        </Layer>
      </Stage>
      {editing?.kind === 'text' ? <TextEditorOverlay el={editing} k={k} panX={panX} panY={panY} /> : null}
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-card/90 px-2 py-1 text-[11px] text-ink-3 shadow-sm" data-testid="zoom-label">
        A3 {scene.orientation} · {Math.round(zoom * 100)}%
      </div>
    </div>
  )
})
