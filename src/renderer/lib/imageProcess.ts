import type { ProcessedImage } from '@shared/library'
import type { WorkerErr, WorkerIn, WorkerOut } from './imageWorker'

let worker: Worker | null = null
let seq = 0
const pending = new Map<number, { resolve: (v: WorkerOut) => void; reject: (e: Error) => void }>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./imageWorker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<WorkerOut | WorkerErr>) => {
    const p = pending.get(e.data.id); if (!p) return
    pending.delete(e.data.id)
    if (e.data.ok) p.resolve(e.data); else p.reject(new Error(e.data.error))
  }
  return worker
}

const EXT_MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
export const mimeToExt = (m: string): string => ({ 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/svg+xml': '.svg' } as Record<string, string>)[m] ?? ''

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer)
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** SVGs are decoded on the main thread (workers cannot rasterise SVG). */
async function processSvg(bytes: Uint8Array): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(new Blob([bytes as unknown as ArrayBuffer], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('The SVG could not be read')); img.src = url })
    return { width: img.naturalWidth || 800, height: img.naturalHeight || 800 }
  } finally { URL.revokeObjectURL(url) }
}

/** Decode + hash + thumbnail + preview + palette, off the UI thread. */
export async function processImage(bytes: Uint8Array, fileName: string, mimeHint?: string): Promise<ProcessedImage & { palette: string[] }> {
  const dot = fileName.lastIndexOf('.')
  let ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : ''
  const mime = EXT_MIME[ext] ?? mimeHint ?? ''
  if (!ext) ext = mimeToExt(mime)
  if (!EXT_MIME[ext]) throw new Error(`Unsupported file type “${ext || mime || 'unknown'}”. Use PNG, JPG, WEBP or SVG.`)
  if (mime === 'image/svg+xml') {
    const { width, height } = await processSvg(bytes)
    return { bytes, fileName, ext, mime, sha256: await sha256Hex(bytes), width, height, thumb: null, preview: null, color: '', palette: [] }
  }
  const id = ++seq
  const copy = bytes.slice().buffer
  const out = await new Promise<WorkerOut>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    const msg: WorkerIn = { id, bytes: copy, mime }
    getWorker().postMessage(msg, [copy])
  })
  return { bytes, fileName, ext, mime, sha256: out.sha256, width: out.width, height: out.height, thumb: new Uint8Array(out.thumb), preview: out.preview ? new Uint8Array(out.preview) : null, color: out.colors[0] ?? '', palette: out.colors }
}
