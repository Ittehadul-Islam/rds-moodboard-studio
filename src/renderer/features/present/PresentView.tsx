import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Layer, Rect, Stage } from 'react-konva'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { parseScene, type Scene } from '@shared/scene'
import { pageSizeMm } from '@shared/units'
import type { BoardMeta, Project, Space } from '@shared/types'
import { api } from '@renderer/lib/api'
import { ensureFonts } from '@renderer/lib/fonts'
import { useUi } from '@renderer/stores/uiStore'
import { useBoard } from '@renderer/stores/boardStore'
import { useBrand } from '@renderer/features/brand/brandStore'
import { loadBoardAssets } from '@renderer/features/editor/loadBoardAssets'
import { ElementNode } from '@renderer/features/editor/nodes'
import { cn } from '@renderer/lib/utils'

interface Slide { board: BoardMeta; space: Space | undefined }

function BoardSlide({ scene, w, h }: { scene: Scene; w: number; h: number }): React.JSX.Element {
  const page = pageSizeMm(scene.orientation)
  const k = Math.min(w / page.w, h / page.h)
  return (
    <Stage width={page.w * k} height={page.h * k} scaleX={k} scaleY={k} listening={false} className="shadow-[0_30px_80px_rgba(0,0,0,.55)]">
      <Layer listening={false}>
        <Rect width={page.w} height={page.h} fill={scene.background} />
        {scene.elements.map((el) => <ElementNode key={el.id} el={el} draggable={false} />)}
      </Layer>
    </Stage>
  )
}

/** Fullscreen slideshow across a project's moodboards (cover → boards). Arrow keys / space / click to move, Esc to leave. */
export function PresentView({ projectId, startBoardId }: { projectId: string; startBoardId?: string }): React.JSX.Element {
  const back = useUi((s) => s.back)
  const [project, setProject] = useState<Project | null>(null)
  const [slides, setSlides] = useState<Slide[]>([])
  const [idx, setIdx] = useState(0) // 0 = cover
  const [scene, setScene] = useState<Scene | null>(null)
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  const [chrome, setChrome] = useState(true)
  const hideTimer = useRef<number>(0)
  const kit = useBrand((s) => s.kit)

  useEffect(() => {
    void useBrand.getState().load()
    void Promise.all([api('projects:get', projectId), api('spaces:list', projectId), api('boards:listProject', projectId)]).then(([p, spaces, boards]) => {
      setProject(p)
      const order = new Map(spaces.map((s, i) => [s.id, i]))
      const list = [...boards].sort((a, b) => (order.get(a.spaceId) ?? 0) - (order.get(b.spaceId) ?? 0) || a.createdAt.localeCompare(b.createdAt))
        .map((b) => ({ board: b, space: spaces.find((s) => s.id === b.spaceId) }))
      setSlides(list)
      const start = startBoardId ? list.findIndex((s) => s.board.id === startBoardId) : -1
      setIdx(start >= 0 ? start + 1 : 0)
    })
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
    const onResize = (): void => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => { window.removeEventListener('resize', onResize); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) }
  }, [projectId, startBoardId])

  const total = slides.length + 1
  const go = useCallback((d: number) => setIdx((i) => Math.max(0, Math.min(total - 1, i + d))), [total])
  const exit = useCallback(() => back(), [back])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1) }
      else if (e.key === 'Home') setIdx(0)
      else if (e.key === 'End') setIdx(total - 1)
      else if (e.key === 'Escape') exit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, exit, total])

  const slide = idx > 0 ? slides[idx - 1] : undefined
  useEffect(() => {
    if (!slide) { setScene(null); return }
    let alive = true
    const live = useBoard.getState()
    const fetchScene = live.boardId === slide.board.id ? Promise.resolve(live.scene) : api('boards:get', slide.board.id).then((b) => (b ? parseScene(b.sceneJson).scene : null))
    void fetchScene.then(async (s) => {
      if (!s || !alive) return
      await Promise.all([ensureFonts(), loadBoardAssets(s)])
      if (alive) setScene(s)
    })
    return () => { alive = false }
  }, [slide])

  const poke = (): void => { setChrome(true); window.clearTimeout(hideTimer.current); hideTimer.current = window.setTimeout(() => setChrome(false), 2500) }
  useEffect(() => { poke(); return () => window.clearTimeout(hideTimer.current) }, [idx])
  const pad = useMemo(() => ({ w: size.w - 80, h: size.h - 110 }), [size])

  return (
    <div data-testid="present" className={cn('fixed inset-0 z-[200] flex select-none flex-col items-center justify-center bg-[#12100e] text-[#efe7da]', !chrome && 'cursor-none')} onMouseMove={poke}
      onClick={(e) => { if ((e.target as HTMLElement).closest('button')) return; go(e.clientX < size.w / 3 ? -1 : 1) }}>
      {idx === 0 ? (
        <div data-testid="present-cover" className="text-center">
          <div className="mb-6 text-[13px] uppercase tracking-[0.5em] text-[#b89a6a]">{kit?.officeName || 'Interior design presentation'}</div>
          <h1 className="font-display text-[clamp(48px,7vw,112px)] font-semibold leading-none">{project?.name}</h1>
          <div className="mx-auto my-8 h-px w-40 bg-[#b89a6a]" />
          <div className="space-y-1 text-[18px] text-[#cbbfae]">
            {project?.client && <div>{project.client}</div>}
            {[project?.location, project?.date].filter(Boolean).join(' · ')}
          </div>
          <div className="mt-10 text-[13px] text-[#8d8273]">{slides.length} moodboard{slides.length === 1 ? '' : 's'} · press → to begin</div>
        </div>
      ) : scene ? <div data-testid="present-slide" data-board={slide?.board.id}><BoardSlide scene={scene} w={pad.w} h={pad.h} /></div> : <div className="text-[#8d8273]">Loading…</div>}

      <div className={cn('pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between px-8 pb-5 pt-10 transition-opacity duration-500', chrome ? 'opacity-100' : 'opacity-0')}
        style={{ background: 'linear-gradient(transparent, rgba(0,0,0,.55))' }}>
        <div className="text-[14px]">{slide ? <><span className="font-semibold">{slide.space?.name}</span><span className="mx-2 text-[#8d8273]">·</span>{slide.board.name}</> : project?.name}</div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button aria-label="Previous" data-testid="present-prev" onClick={() => go(-1)} className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20 [&_svg]:size-5"><ChevronLeft /></button>
          <span data-testid="present-counter" className="w-16 text-center text-[13px] tabular-nums">{idx + 1} / {total}</span>
          <button aria-label="Next" data-testid="present-next" onClick={() => go(1)} className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20 [&_svg]:size-5"><ChevronRight /></button>
          <button aria-label="Exit presentation" data-testid="present-exit" onClick={exit} className="ml-3 grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20 [&_svg]:size-5"><X /></button>
        </div>
      </div>
    </div>
  )
}
