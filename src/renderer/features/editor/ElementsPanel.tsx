import { Circle, Minus, Square } from 'lucide-react'
import type { BoardElement } from '@shared/scene'
import { ORNAMENTS } from '@shared/ornaments'
import { makeOrnament, makeShape, makeSwatch, makeText } from '@shared/elements'
import { withFallback } from '@shared/fonts'
import { useBoard } from '@renderer/stores/boardStore'
import { setDragPayload } from './dragData'
import { pageSizeMm } from '@shared/units'

const TEXT_PRESETS: { label: string; make: () => BoardElement; style: React.CSSProperties }[] = [
  { label: 'MOODBOARD', style: { fontFamily: 'Cormorant Garamond', fontSize: 24, fontWeight: 600, letterSpacing: '0.04em' },
    make: () => makeText({ text: 'MOODBOARD', fontFamily: 'Cormorant Garamond', fontSize: 22, fontStyle: 'bold', w: 180, h: 26, letterSpacing: 0.6 }) },
  { label: 'Elegant Living', style: { fontFamily: 'Great Vibes', fontSize: 24 },
    make: () => makeText({ text: 'Elegant Living', fontFamily: 'Great Vibes', fontSize: 16, w: 150, h: 20, color: '#8c6a3a' }) },
  { label: 'SECTION TITLE', style: { fontFamily: 'Montserrat', fontSize: 11, fontWeight: 600, letterSpacing: '0.2em' },
    make: () => makeText({ text: 'SECTION TITLE', fontFamily: 'Montserrat', fontSize: 4, fontStyle: 'bold', w: 90, h: 6, letterSpacing: 0.9 }) },
  { label: 'Body text paragraph', style: { fontFamily: 'Montserrat', fontSize: 11 },
    make: () => makeText({ text: 'A refined blend of organic textures, soft curves and contemporary details.', fontFamily: 'Montserrat', fontSize: 3.4, w: 110, h: 16, lineHeight: 1.45, color: '#4a4038' }) },
  { label: 'বাংলা লেখা', style: { fontFamily: 'Noto Sans Bengali', fontSize: 14 },
    make: () => makeText({ text: 'বসার ঘর', fontFamily: 'Noto Sans Bengali', fontSize: 6, w: 80, h: 10 }) }
]

function Tile({ make, children, label, testId }: { make: () => BoardElement; children: React.ReactNode; label: string; testId?: string }): React.JSX.Element {
  const add = useBoard((s) => s.add)
  const place = (): void => {
    const el = make(); const scene = useBoard.getState().scene; const p = pageSizeMm(scene.orientation)
    const n = scene.elements.length % 8
    add([{ ...el, x: (p.w - el.w) / 2 + n * 4, y: (p.h - el.h) / 2 + n * 4 }], `Add ${el.name}`)
  }
  return (
    <button title={label} aria-label={label} data-testid={testId} draggable onDragStart={(e) => setDragPayload(e, { kind: 'element', element: make() })} onClick={place}
      className="flex min-h-12 items-center justify-center overflow-hidden rounded-lg border border-line bg-card px-2 py-2 text-ink hover:border-brass/70 hover:shadow-card">{children}</button>
  )
}

export function ElementsPanel(): React.JSX.Element {
  return (
    <div className="space-y-4 px-3 py-3" data-testid="elements-panel">
      <div>
        <div className="eyebrow mb-2">Text</div>
        <div className="grid gap-1.5">{TEXT_PRESETS.map((t, i) => <Tile key={t.label} make={t.make} label={`Add text: ${t.label}`} testId={`text-preset-${i}`}><span className="truncate" style={{ ...t.style, fontFamily: withFallback(String(t.style.fontFamily)) }}>{t.label}</span></Tile>)}</div>
      </div>
      <div>
        <div className="eyebrow mb-2">Shapes</div>
        <div className="grid grid-cols-4 gap-1.5 [&_svg]:size-5">
          <Tile make={() => makeShape('rect')} label="Rectangle" testId="shape-rect"><Square /></Tile>
          <Tile make={() => makeShape('ellipse')} label="Ellipse"><Circle /></Tile>
          <Tile make={() => makeShape('line')} label="Line"><Minus /></Tile>
          <Tile make={() => makeShape('arch')} label="Arch"><svg viewBox="0 0 20 24" className="size-5"><path d="M2 23V10a8 8 0 0 1 16 0v13Z" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></Tile>
        </div>
      </div>
      <div>
        <div className="eyebrow mb-2">Dividers & ornaments</div>
        <div className="grid grid-cols-2 gap-1.5">
          {ORNAMENTS.map((o) => (
            <Tile key={o.key} make={() => makeOrnament(o.key)} label={o.name} testId={`orn-${o.key}`}>
              <svg viewBox={`0 0 ${o.vb[0]} ${o.vb[1]}`} className="h-7 w-full text-brass"><path d={o.d} fill={o.stroke ? 'none' : 'currentColor'} stroke={o.stroke ? 'currentColor' : 'none'} strokeWidth={o.vb[0] / 60} strokeLinecap="round" /></svg>
            </Tile>
          ))}
        </div>
      </div>
      <div>
        <div className="eyebrow mb-2">Swatch</div>
        <Tile make={() => makeSwatch('#a8834f')} label="Colour swatch" testId="add-swatch"><span className="size-6 rounded-full bg-brass" /><span className="ml-2 font-mono text-[11px]">#A8834F</span></Tile>
      </div>
    </div>
  )
}
