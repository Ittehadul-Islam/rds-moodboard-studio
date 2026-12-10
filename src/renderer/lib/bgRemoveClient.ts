import { create } from 'zustand'
import type { BgIn, BgOut } from './bgWorker'

let worker: Worker | null = null, seq = 0
const pending = new Map<number, (r: BgOut) => void>()
function w(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./bgWorker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<BgOut>) => { pending.get(e.data.id)?.(e.data); pending.delete(e.data.id) }
  return worker
}

/** Remove a plain backdrop (white/grey/flat) → transparent PNG bytes. Off the UI thread, fully offline. */
export function removeBackgroundBytes(bytes: Uint8Array, mime: string, tolerance = 28): Promise<{ png: Uint8Array; removed: number }> {
  const id = ++seq
  const copy = bytes.slice().buffer
  return new Promise((resolve, reject) => {
    pending.set(id, (r) => (r.ok ? resolve({ png: new Uint8Array(r.png), removed: r.removed }) : reject(new Error(r.error))))
    w().postMessage({ id, bytes: copy, mime, tolerance } satisfies BgIn, [copy])
  })
}

/** Import preference: strip plain backgrounds from JPG product shots on import (off by default). */
export const useImportPrefs = create<{ removeBg: boolean; set: (v: boolean) => void }>((set) => ({
  removeBg: localStorage.getItem('rds.removeBg') === '1',
  set: (v) => { localStorage.setItem('rds.removeBg', v ? '1' : '0'); set({ removeBg: v }) }
}))
