import { removeBackgroundBytes, useImportPrefs } from '@renderer/lib/bgRemoveClient'
import type { Asset, ImportResult, ImportTarget, ProcessedImage } from '@shared/library'
import { assetUrl } from '@shared/library'
import { isImageFile } from '@shared/folderMapper'
import { api } from '@renderer/lib/api'
import { processImage } from '@renderer/lib/imageProcess'
import { useAssets } from '@renderer/stores/assetStore'
import { toast } from '@renderer/components/ui/toast'
import { useLibraryEvents } from './libraryEvents'
import { deleteBatch } from './libraryDelete'
import { nanoid } from 'nanoid'

export interface ImportOutcome { assets: Asset[]; result: ImportResult }

/** Expand dropped/selected paths: folders become their image files (recursively). */
export async function expandPaths(paths: string[]): Promise<string[]> {
  const out: string[] = []
  for (const p of paths) {
    if (isImageFile(p)) { out.push(p); continue }
    const { rows } = await api('assets:scanFolder', p)
    if (rows.length) out.push(...rows.map((r) => r.absPath))
    else out.push(p) // let it fail with a readable message
  }
  return out
}

async function processMany(sources: { name: string; load: () => Promise<{ bytes: Uint8Array; mime?: string }> }[], onProgress?: (done: number, total: number) => void):
  Promise<{ ok: ProcessedImage[]; failed: { fileName: string; error: string }[] }> {
  const ok: ProcessedImage[] = [], failed: { fileName: string; error: string }[] = []
  let done = 0
  const queue = [...sources]
  const runOne = async (): Promise<void> => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      try {
        let { bytes, mime } = await s.load()
        let name = s.name
        if (useImportPrefs.getState().removeBg && (mime === 'image/jpeg' || /\.jpe?g$/i.test(name))) {
          try { bytes = (await removeBackgroundBytes(bytes, 'image/jpeg')).png; mime = 'image/png'; name = name.replace(/\.jpe?g$/i, '') + '.png' } catch { /* no plain backdrop → keep the photo as is */ }
        }
        const { palette: _p, ...img } = await processImage(bytes, name, mime)
        ok.push(img)
      } catch (e) { failed.push({ fileName: s.name, error: (e as Error).message }) }
      onProgress?.(++done, sources.length)
    }
  }
  await Promise.all([runOne(), runOne(), runOne()])
  return { ok, failed }
}

export interface Batch { id: string; label: string }
export const newBatch = (label: string): Batch => ({ id: nanoid(12), label })
const pathLabel = (paths: string[], files: number): string => {
  const name = (p: string): string => p.split(/[\\/]/).filter(Boolean).pop() ?? p
  if (paths.length === 1) return isImageFile(paths[0]!) ? name(paths[0]!) : `Folder “${name(paths[0]!)}” (${files} images)`
  return `${files} images (${paths.slice(0, 2).map(name).join(', ')}${paths.length > 2 ? ', …' : ''})`
}

function report(res: ImportResult, extraFailed: { fileName: string; error: string }[], batch: Batch, undo: boolean): void {
  const failed = [...extraFailed, ...res.failed]
  if (res.created.length) toast.success(`Imported ${res.created.length} image${res.created.length === 1 ? '' : 's'}`, batch.label, undo ? { label: 'Undo import', run: () => void deleteBatch(batch, { ask: false }) } : undefined)
  if (res.duplicates.length) toast.info(`${res.duplicates.length} already in the library`, res.duplicates.slice(0, 3).map((d) => `${d.fileName} = “${d.existing.name}”`).join('\n'))
  if (failed.length) toast.error(`${failed.length} file${failed.length === 1 ? '' : 's'} could not be imported`, failed.slice(0, 3).map((f) => `${f.fileName}: ${f.error}`).join('\n'))
}

async function finish(items: ProcessedImage[], failed: { fileName: string; error: string }[], target: ImportTarget, batch: Batch): Promise<ImportOutcome> {
  const result: ImportResult = items.length ? await api('assets:import', items, target, { batch }) : { created: [], duplicates: [], failed: [] }
  report(result, failed, batch, target.segment !== 'logo') // logos belong to the brand kit, managed in Settings
  result.failed = [...failed, ...result.failed]
  const assets = [...result.created, ...result.duplicates.map((d) => d.existing)]
  useAssets.getState().put(assets)
  if (result.created.length) useLibraryEvents.getState().bump()
  return { assets, result }
}

/** Import files from disk paths (dialog, Explorer drag-drop, whole folders). */
export async function importPaths(paths: string[], target: ImportTarget, onProgress?: (d: number, t: number) => void, batch?: Batch): Promise<ImportOutcome> {
  const files = await expandPaths(paths)
  const b = batch ?? newBatch(pathLabel(paths, files.length))
  const { ok, failed } = await processMany(files.map((p) => ({ name: p.split(/[\\/]/).pop() ?? p, load: async () => { const r = await api('assets:readFile', p); return { bytes: r.bytes, mime: r.mime } } })), onProgress)
  return finish(ok, failed, target, b)
}

/** Import in-memory files/blobs (clipboard paste, browser File objects without a path). */
export async function importBlobs(files: (File | Blob)[], target: ImportTarget, batch?: Batch): Promise<ImportOutcome> {
  const { ok, failed } = await processMany(files.map((f, i) => ({
    name: f instanceof File && f.name ? f.name : `Pasted image ${new Date().toLocaleString().replace(/[/:]/g, '-')}${i ? ` ${i + 1}` : ''}.${(f.type.split('/')[1] ?? 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg')}`,
    load: async () => ({ bytes: new Uint8Array(await f.arrayBuffer()), mime: f.type })
  })))
  return finish(ok, failed, target, batch ?? newBatch(files.length === 1 ? `Pasted image ${new Date().toLocaleTimeString()}` : `${files.length} pasted images`))
}

/** Files from a DOM drop/paste event: prefer real disk paths (Explorer), fall back to blobs. */
export async function importDataTransfer(dt: DataTransfer, target: ImportTarget): Promise<ImportOutcome | null> {
  const files = [...dt.files]
  if (!files.length) {
    const items = [...dt.items].filter((i) => i.kind === 'file' && i.type.startsWith('image/')).map((i) => i.getAsFile()).filter((f): f is File => !!f)
    return items.length ? importBlobs(items, target) : null
  }
  const withPaths = files.map((f) => ({ f, p: window.rds.pathForFile(f) }))
  const disk = withPaths.filter((x) => x.p).map((x) => x.p)
  const mem = withPaths.filter((x) => !x.p).map((x) => x.f)
  const a = disk.length ? await importPaths(disk, target) : null
  const b = mem.length ? await importBlobs(mem, target) : null
  if (a && b) return { assets: [...a.assets, ...b.assets], result: { created: [...a.result.created, ...b.result.created], duplicates: [...a.result.duplicates, ...b.result.duplicates], failed: [...a.result.failed, ...b.result.failed] } }
  return a ?? b
}

/** Strip the plain backdrop of a library image (replaces it everywhere it is used). */
export async function removeAssetBackground(a: Asset): Promise<Asset | null> {
  try {
    const bytes = new Uint8Array(await (await fetch(assetUrl(a))).arrayBuffer())
    const { png, removed } = await removeBackgroundBytes(bytes, a.mime)
    const { palette: _p, ...img } = await processImage(png, `${a.name}.png`, 'image/png')
    const next = await api('assets:replace', a.id, img)
    useAssets.getState().put([next]); useLibraryEvents.getState().bump()
    toast.success('Background removed', `${Math.round(removed * 100)}% of the image is now transparent.`)
    return next
  } catch (e) { toast.error('Could not remove background', (e as Error).message); return null }
}

export async function replaceAssetImage(id: string, path: string): Promise<Asset | null> {
  try {
    const r = await api('assets:readFile', path)
    const { palette: _p, ...img } = await processImage(r.bytes, r.fileName, r.mime)
    const a = await api('assets:replace', id, img)
    useAssets.getState().put([a]); useLibraryEvents.getState().bump()
    toast.success('Image replaced', 'Every moodboard using it now shows the new image.')
    return a
  } catch (e) { toast.error('Could not replace image', (e as Error).message); return null }
}
