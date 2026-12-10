import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { CheckCircle2, FileDown, FileImage, FileText, FolderOpen, Layers, Presentation, XCircle } from 'lucide-react'
import { EXPORT_FORMATS, FORMAT_LABEL, type ExportFormat } from '@shared/export/types'
import type { BoardMeta } from '@shared/types'
import { Dialog } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import { toast } from '@renderer/components/ui/toast'
import { api } from '@renderer/lib/api'
import { cn } from '@renderer/lib/utils'
import { useBrand } from '@renderer/features/brand/brandStore'
import { runExport, type ExportResult } from './exporter'

interface Req { projectId: string; projectName: string; boardId?: string; boardName?: string; scope?: 'board' | 'project' }
export const useExportDialog = create<{ req: Req | null; open: (r: Req) => void; close: () => void }>((set) => ({ req: null, open: (req) => set({ req }), close: () => set({ req: null }) }))

const ICON: Record<ExportFormat, React.JSX.Element> = { pdf: <FileText />, png: <FileImage />, jpeg: <FileImage />, psd: <Layers />, pptx: <Presentation /> }
const HINT: Record<ExportFormat, string> = {
  pdf: 'A3 · vector text · 300 DPI images', png: '3508 × 4961 px · 300 DPI', jpeg: '3508 × 4961 px · smaller file',
  psd: 'One layer per item, folders per segment', pptx: 'Editable text, shapes and swatches'
}
const fmtSize = (n: number): string => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`)

/** Export dialog: format, scope, JPEG quality → progress bar → validation summary + "Open folder". Never blocks the UI. */
export function ExportDialog(): React.JSX.Element {
  const { req, close } = useExportDialog()
  const [format, setFormat] = useState<ExportFormat>('pdf')
  const [scope, setScope] = useState<'board' | 'project'>('board')
  const [quality, setQuality] = useState(92)
  const [boards, setBoards] = useState<BoardMeta[]>([])
  const [busy, setBusy] = useState<{ phase: string; f: number } | null>(null)
  const [result, setResult] = useState<ExportResult | null>(null)
  useEffect(() => {
    if (!req) return
    setResult(null); setBusy(null); setScope(req.scope ?? (req.boardId ? 'board' : 'project'))
    void api('boards:listProject', req.projectId).then(setBoards)
  }, [req])
  const multi = format === 'pdf' || format === 'pptx'
  const effScope = multi ? scope : 'board'
  const current = boards.find((b) => b.id === req?.boardId) ?? boards[0]
  const go = async (): Promise<void> => {
    if (!req || !current) return
    const list = effScope === 'project' ? boards : [current]
    setResult(null); setBusy({ phase: 'Preparing', f: 0 })
    try {
      const kit = await useBrand.getState().load().catch(() => null)
      const name = effScope === 'project' ? req.projectName : `${req.projectName} – ${current.name}`
      const r = await runExport({ format, boards: list.map((b) => ({ id: b.id, name: b.name, orientation: b.orientation })), fileName: name, jpegQuality: quality / 100, author: kit?.officeName || undefined },
        (phase, f) => setBusy({ phase, f }))
      if (!r) { setBusy(null); return }
      setResult(r)
      if (r.report.ok) toast.success('Export complete', `${r.path.split(/[\\/]/).pop()} · ${fmtSize(r.size)}${r.skipped ? ` · ${r.skipped} board(s) with another orientation skipped` : ''}`)
      else toast.error('Export written, but a check failed', r.report.checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`).join('; '))
    } catch (e) { toast.error('Export failed', (e as Error).message) } finally { setBusy(null) }
  }
  return (
    <Dialog open={!!req} onOpenChange={(o) => { if (!o && !busy) close() }} title="Export" description={current ? `${req?.projectName} · ${effScope === 'project' ? `${boards.length} moodboard(s)` : current.name}` : undefined} className="w-[min(600px,94vw)]"
      footer={result ? <>
        <Button variant="ghost" onClick={close}>Close</Button>
        <Button data-testid="export-open-folder" onClick={() => void api('app:showItemInFolder', result.path)}><FolderOpen />Open folder</Button>
      </> : <>
        <Button variant="ghost" disabled={!!busy} onClick={close}>Cancel</Button>
        <Button variant="primary" data-testid="export-go" disabled={!!busy || !current} onClick={() => void go()}><FileDown />{busy ? 'Exporting…' : 'Export'}</Button>
      </>}>
      <div data-testid="export-dialog" className="space-y-4">
        <div className="grid grid-cols-5 gap-2">
          {EXPORT_FORMATS.map((f) => (
            <button key={f} data-testid={`export-format-${f}`} disabled={!!busy} onClick={() => { setFormat(f); setResult(null) }} title={HINT[f]}
              className={cn('flex flex-col items-center gap-1 rounded-lg border px-1 py-3 text-[11.5px] [&_svg]:size-5', format === f ? 'border-brass bg-brass-soft font-semibold' : 'border-line hover:border-brass/50')}>
              {ICON[f]}{f.toUpperCase()}
            </button>
          ))}
        </div>
        <p className="text-[12.5px] text-ink-2"><b>{FORMAT_LABEL[format]}</b> — {HINT[format]}</p>
        {multi && boards.length > 1 && (
          <div className="flex gap-4 text-[13px]">
            <label className="flex items-center gap-1.5"><input type="radio" checked={scope === 'board'} onChange={() => setScope('board')} data-testid="export-scope-board" />This moodboard</label>
            <label className="flex items-center gap-1.5"><input type="radio" checked={scope === 'project'} onChange={() => setScope('project')} data-testid="export-scope-project" />All {boards.length} moodboards in the project</label>
          </div>
        )}
        {format === 'jpeg' && (
          <label className="flex items-center gap-3 text-[13px]">JPEG quality
            <input type="range" min={50} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="flex-1 accent-[var(--color-brass)]" data-testid="export-quality" />
            <span className="w-10 text-right tabular-nums">{quality}</span>
          </label>
        )}
        {busy && (
          <div data-testid="export-progress">
            <div className="mb-1 flex justify-between text-[12px] text-ink-2"><span>{busy.phase}…</span><span>{Math.round(busy.f * 100)}%</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-paper-2"><div className="h-full rounded-full bg-brass transition-[width]" style={{ width: `${Math.max(3, busy.f * 100)}%` }} /></div>
          </div>
        )}
        {result && (
          <div data-testid="export-result" className="rounded-lg border border-line bg-paper px-3 py-2.5 text-[12.5px]">
            <div className="mb-1.5 break-all font-medium">{result.path}</div>
            <div className="mb-2 text-ink-3">{fmtSize(result.size)} · {(result.ms / 1000).toFixed(1)} s</div>
            <ul className="space-y-0.5">{result.report.checks.map((c) => (
              <li key={c.name} className="flex items-start gap-1.5 [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0" data-testid={`check-${c.ok ? 'ok' : 'fail'}`}>
                {c.ok ? <CheckCircle2 className="text-ok" /> : <XCircle className="text-danger" />}<span><b>{c.name}</b> — {c.detail}</span>
              </li>))}</ul>
          </div>
        )}
      </div>
    </Dialog>
  )
}
