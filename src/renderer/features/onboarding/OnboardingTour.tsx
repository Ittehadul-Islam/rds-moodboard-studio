import { useEffect, useLayoutEffect, useState } from 'react'
import { create } from 'zustand'
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react'
import { api } from '@renderer/lib/api'
import { useUi } from '@renderer/stores/uiStore'
import { Button } from '@renderer/components/ui/button'

interface Step { target?: string; title: string; body: string }
export const TOUR: Step[] = [
  { title: 'Welcome to RDS Moodboard Studio', body: 'Build A3 interior moodboards, present them full-screen and export print-ready PDF, PNG/JPEG, layered PSD and editable PowerPoint — all offline. This 1-minute tour shows the essentials.' },
  { target: 'new-project', title: 'Start a project', body: 'A project holds spaces (a whole apartment or single rooms); each space has moodboards with versions and a Draft / Presented / Approved status.' },
  { target: 'import-project', title: 'Share between office PCs', body: 'Projects travel as one .rdsmood file (Back up in the project header). Import them here, or simply double-click the file.' },
  { target: 'nav-library', title: 'Your library', body: 'Materials, furniture, lighting, decor, inspiration and logos. Import single images, whole folder trees (auto-mapped to categories) or a .rdslib from a colleague.' },
  { target: 'nav-settings', title: 'Brand kit & data folder', body: 'Upload the office logo and title-block details once — every new moodboard gets them. The data folder can live on a shared drive.' },
  { title: 'In the editor', body: 'Left: segment library (drag onto the page, click to add, Ctrl+V to paste, drop files from Explorer). Centre: the A3 page. Right: properties and layers. Pick a design theme to get a palette, fonts and a layout template in one click; Export and Present sit top-right. Ctrl+Z undoes anything.' }
]

export const useTour = create<{ step: number | null; start: () => void; set: (s: number | null) => void }>((set) => ({ step: null, start: () => set({ step: 0 }), set: (step) => set({ step }) }))

/** First-launch coach marks (spotlight + card). Can be replayed from Settings. */
export function OnboardingTour(): React.JSX.Element | null {
  const info = useUi((s) => s.info)
  const route = useUi((s) => s.route)
  const navigate = useUi((s) => s.navigate)
  const { step, set } = useTour()
  const [box, setBox] = useState<DOMRect | null>(null)
  useEffect(() => { if (info && !info.onboardingDone && step === null) set(0) }, [info, step, set])
  useEffect(() => { if (step !== null && route.name !== 'dashboard') navigate({ name: 'dashboard' }) }, [step, route.name, navigate])
  const s = step !== null ? TOUR[step] : undefined
  useLayoutEffect(() => {
    if (!s?.target) { setBox(null); return }
    const upd = (): void => setBox(document.querySelector(`[data-testid="${s.target}"]`)?.getBoundingClientRect() ?? null)
    upd()
    const t = window.setInterval(upd, 250)
    window.addEventListener('resize', upd)
    return () => { window.clearInterval(t); window.removeEventListener('resize', upd) }
  }, [s])
  if (step === null || !s) return null
  const finish = (): void => { set(null); void api('app:setOnboardingDone', true); const i = useUi.getState().info; if (i) useUi.getState().setInfo({ ...i, onboardingDone: true }) }
  const last = step === TOUR.length - 1
  const pad = 8
  const card: React.CSSProperties = box
    ? { left: Math.min(window.innerWidth - 380, Math.max(16, box.left + box.width / 2 - 180)), top: box.bottom + 16 + 220 > window.innerHeight ? Math.max(16, box.top - 236) : box.bottom + 16 }
    : { left: '50%', top: '50%', transform: 'translate(-50%,-50%)' }
  return (
    <div className="fixed inset-0 z-[150]" data-testid="tour" role="dialog" aria-label="Getting started tour">
      {box ? (
        <div className="pointer-events-none absolute rounded-xl ring-2 ring-brass transition-all duration-300"
          style={{ left: box.left - pad, top: box.top - pad, width: box.width + pad * 2, height: box.height + pad * 2, boxShadow: '0 0 0 9999px rgba(18,16,14,.62)' }} />
      ) : <div className="absolute inset-0 bg-[rgba(18,16,14,.62)]" />}
      <div className="animate-in absolute w-[360px] rounded-xl border border-line bg-card p-5 shadow-pop" style={card}>
        <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-brass"><Sparkles className="size-3.5" />Step {step + 1} of {TOUR.length}</div>
        <h3 className="font-display text-[22px] font-semibold leading-tight">{s.title}</h3>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{s.body}</p>
        <div className="mt-4 flex items-center justify-between">
          <Button variant="ghost" size="sm" data-testid="tour-skip" onClick={finish}>{last ? 'Close' : 'Skip tour'}</Button>
          <div className="flex gap-2">
            {step > 0 && <Button size="sm" data-testid="tour-back" onClick={() => set(step - 1)}><ArrowLeft />Back</Button>}
            <Button size="sm" variant="primary" data-testid="tour-next" onClick={() => (last ? finish() : set(step + 1))}>{last ? 'Get started' : <>Next<ArrowRight /></>}</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
