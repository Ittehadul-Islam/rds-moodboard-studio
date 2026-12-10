/// <reference lib="webworker" />
import { removeBackground } from '@shared/bgRemove'

export interface BgIn { id: number; bytes: ArrayBuffer; mime: string; tolerance: number }
export type BgOut = { id: number; ok: true; png: ArrayBuffer; removed: number } | { id: number; ok: false; error: string }
const MAX = 4000 // long side; larger photos are scaled first (memory)

self.onmessage = async (e: MessageEvent<BgIn>) => {
  const { id, bytes, mime, tolerance } = e.data
  try {
    const blob = new Blob([bytes], { type: mime })
    const probe = await createImageBitmap(blob)
    const s = Math.min(1, MAX / Math.max(probe.width, probe.height))
    const w = Math.round(probe.width * s), h = Math.round(probe.height * s)
    probe.close()
    const bmp = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
    const c = new OffscreenCanvas(w, h), ctx = c.getContext('2d')!
    ctx.drawImage(bmp, 0, 0); bmp.close()
    const r = removeBackground(ctx.getImageData(0, 0, w, h).data, w, h, { tolerance })
    if (!r.backdrop) throw new Error('No plain background found around the edges of this image.')
    ctx.putImageData(new ImageData(r.data as unknown as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0)
    const png = await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()
    ;(self as unknown as Worker).postMessage({ id, ok: true, png, removed: r.removed } satisfies BgOut, [png])
  } catch (err) {
    ;(self as unknown as Worker).postMessage({ id, ok: false, error: err instanceof Error ? err.message : 'Background removal failed' } satisfies BgOut)
  }
}
