import { parseScene, type Scene } from '@shared/scene'
import { pagePixels, type Orientation } from '@shared/units'
import { FORMAT_EXT, safeFileName, type ExportFormat, type ExportPage } from '@shared/export/types'
import { buildPdf } from '@shared/export/pdf'
import { buildPsd } from '@shared/export/psd'
import { buildPptx, expectedPptxObjects } from '@shared/export/pptx'
import { validatePdf, validatePptx, validatePsd, validateRaster, type ValidationReport } from '@shared/export/validate'
import { api } from '@renderer/lib/api'
import { useBoard } from '@renderer/stores/boardStore'
import { collectPage, PX_PER_MM } from './render'

const fontModules = import.meta.glob('../../assets/fonts/*.ttf', { query: '?inline', import: 'default' }) as Record<string, () => Promise<string>>
async function loadFont(file: string): Promise<Uint8Array> {
  const key = Object.keys(fontModules).find((k) => k.endsWith(`/${file}`))
  if (!key) throw new Error(`Font ${file} is not bundled`)
  const dataUrl = await fontModules[key]!()
  return new Uint8Array(await (await fetch(dataUrl)).arrayBuffer())
}

export interface ExportBoardRef { id: string; name: string; orientation: Orientation }
export interface ExportRequest { format: ExportFormat; boards: ExportBoardRef[]; fileName: string; jpegQuality: number; author?: string }
export interface ExportResult { path: string; size: number; report: ValidationReport; ms: number; skipped: number }
export type Progress = (phase: string, fraction: number) => void

async function sceneOf(b: ExportBoardRef): Promise<Scene> {
  const st = useBoard.getState()
  if (st.boardId === b.id) return st.scene
  const board = await api('boards:get', b.id)
  if (!board) throw new Error(`Moodboard “${b.name}” was not found`)
  return parseScene(board.sceneJson).scene
}

/** Ask where to save, render at 300 DPI, build the file, validate it, write it. Returns null if the user cancels. */
export async function runExport(req: ExportRequest, progress: Progress): Promise<ExportResult | null> {
  const ext = FORMAT_EXT[req.format]
  const file = await api('export:chooseFile', safeFileName(req.fileName), ext)
  if (!file) return null
  const t0 = performance.now()
  // PNG/JPEG/PSD are single-page formats; PPTX needs one slide size
  let boards = req.format === 'pdf' ? req.boards : req.format === 'pptx' ? req.boards.filter((b) => b.orientation === req.boards[0]!.orientation) : req.boards.slice(0, 1)
  const skipped = req.boards.length - boards.length
  if (!boards.length) boards = req.boards.slice(0, 1)

  const scenes: Scene[] = []
  for (const b of boards) scenes.push(await sceneOf(b))
  const totalItems = scenes.reduce((n, s) => n + s.elements.length, 0) || 1
  let done = 0
  const flatOnly = req.format === 'png' || req.format === 'jpeg'
  const pages: ExportPage[] = []
  for (let i = 0; i < scenes.length; i++) {
    progress(`Rendering ${boards[i]!.name}`, done / totalItems * 0.8)
    pages.push(await collectPage(scenes[i]!, boards[i]!.name, {
      encoded: req.format === 'pdf' || req.format === 'pptx', rgba: req.format === 'psd',
      flat: req.format === 'png' ? 'png' : req.format === 'jpeg' ? 'jpeg' : req.format === 'psd' ? 'rgba' : undefined,
      jpegQuality: req.jpegQuality, itemsSkip: flatOnly
    }, () => { done++; progress(`Rendering ${boards[i]!.name}`, (done / totalItems) * 0.8) }))
  }
  progress('Building file', 0.85)
  let bytes: Uint8Array
  let report: ValidationReport
  const first = pages[0]!
  const orient: Orientation = first.w > first.h ? 'landscape' : 'portrait'
  switch (req.format) {
    case 'pdf':
      bytes = await buildPdf(pages, loadFont, { title: req.fileName, author: req.author })
      report = await validatePdf(bytes, { pages: pages.length })
      break
    case 'png': case 'jpeg': {
      bytes = (req.format === 'png' ? first.flat?.png : first.flat?.jpeg) ?? new Uint8Array()
      const px = pagePixels(orient)
      report = validateRaster(bytes, { type: req.format, width: px.w, height: px.h })
      break
    }
    case 'psd': {
      bytes = buildPsd(first, { pxPerMm: PX_PER_MM })
      const px = pagePixels(orient)
      const layers = ['Background', ...first.items.flatMap((it) => [it.name, ...(it.label ? [`${it.name} – label`] : [])])]
      report = validatePsd(bytes, { width: px.w, height: px.h, layers, groups: [...new Set(first.items.map((it) => it.folder[0]!))] })
      break
    }
    case 'pptx':
      bytes = await buildPptx(pages, { title: req.fileName, author: req.author })
      report = await validatePptx(bytes, { slides: pages.length, objects: pages.map(expectedPptxObjects), widthMm: first.w, heightMm: first.h })
      break
  }
  progress('Saving', 0.95)
  const w = await api('export:write', file, bytes)
  progress('Done', 1)
  return { ...w, report, ms: Math.round(performance.now() - t0), skipped }
}
