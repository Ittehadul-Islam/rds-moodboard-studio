/// <reference lib="webworker" />
import { extractPalette } from '@shared/palette'

export interface WorkerIn { id: number; bytes: ArrayBuffer; mime: string }
export interface WorkerOut { id: number; ok: true; sha256: string; width: number; height: number; thumb: ArrayBuffer; preview: ArrayBuffer | null; colors: string[] }
export interface WorkerErr { id: number; ok: false; error: string }

const THUMB = 320
const PREVIEW = 1600

async function render(bmpSrc: Blob, w: number, h: number, max: number): Promise<ArrayBuffer> {
  const s = Math.min(1, max / Math.max(w, h))
  const tw = Math.max(1, Math.round(w * s)), th = Math.max(1, Math.round(h * s))
  const bmp = await createImageBitmap(bmpSrc, { resizeWidth: tw, resizeHeight: th, resizeQuality: 'high' })
  const c = new OffscreenCanvas(tw, th)
  c.getContext('2d')!.drawImage(bmp, 0, 0)
  bmp.close()
  const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.86 })
  return blob.arrayBuffer()
}

self.onmessage = async (e: MessageEvent<WorkerIn>) => {
  const { id, bytes, mime } = e.data
  try {
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    const sha256 = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
    const blob = new Blob([bytes], { type: mime })
    const full = await createImageBitmap(blob)
    const width = full.width, height = full.height
    full.close()
    const thumb = await render(blob, width, height, THUMB)
    const preview = Math.max(width, height) > PREVIEW ? await render(blob, width, height, PREVIEW) : null
    // palette from a tiny copy
    const small = await createImageBitmap(blob, { resizeWidth: 64, resizeHeight: Math.max(1, Math.round((64 * height) / width)) })
    const c = new OffscreenCanvas(small.width, small.height); const ctx = c.getContext('2d')!
    ctx.drawImage(small, 0, 0); small.close()
    const colors = extractPalette(ctx.getImageData(0, 0, c.width, c.height).data, 6)
    const out: WorkerOut = { id, ok: true, sha256, width, height, thumb, preview, colors }
    ;(self as unknown as Worker).postMessage(out, [thumb, ...(preview ? [preview] : [])])
  } catch (err) {
    const out: WorkerErr = { id, ok: false, error: err instanceof Error && err.message ? err.message : 'The image could not be decoded (corrupt or unsupported file)' }
    ;(self as unknown as Worker).postMessage(out)
  }
}
