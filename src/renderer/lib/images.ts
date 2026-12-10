import { useEffect, useState } from 'react'

/** Shared HTMLImageElement cache (decoded once, reused by canvas + thumbnails). */
const cache = new Map<string, { img: HTMLImageElement; ok: boolean | null; waiters: Set<() => void> }>()

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    let entry = cache.get(src)
    if (!entry) {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      entry = { img, ok: null, waiters: new Set() }
      cache.set(src, entry)
      const e = entry
      img.onload = () => { e.ok = true; e.waiters.forEach((w) => w()) }
      img.onerror = () => { e.ok = false; e.waiters.forEach((w) => w()) }
      img.src = src
    }
    const e = entry
    if (e.ok === true) return resolve(e.img)
    if (e.ok === false) return reject(new Error(`Could not load image ${src}`))
    const w = (): void => { e.waiters.delete(w); if (e.ok) resolve(e.img); else reject(new Error(`Could not load image ${src}`)) }
    e.waiters.add(w)
  })
}

export function invalidateImage(srcPrefix: string): void {
  for (const k of cache.keys()) if (k.startsWith(srcPrefix)) cache.delete(k)
}

export type ImgState = { img: HTMLImageElement | null; status: 'loading' | 'ok' | 'error' }
export function useImage(src: string | null | undefined): ImgState {
  const [st, setSt] = useState<ImgState>({ img: null, status: 'loading' })
  useEffect(() => {
    if (!src) { setSt({ img: null, status: 'error' }); return }
    let alive = true
    setSt({ img: null, status: 'loading' })
    loadImage(src).then((img) => alive && setSt({ img, status: 'ok' })).catch(() => alive && setSt({ img: null, status: 'error' }))
    return () => { alive = false }
  }, [src])
  return st
}
