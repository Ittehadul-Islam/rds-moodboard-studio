import type { BoardElement } from '@shared/scene'

/** HTML5 drag payload from sidebars onto the canvas. */
export const DRAG_MIME = 'application/x-rds-element'
export type DragPayload = { kind: 'element'; element: BoardElement } | { kind: 'asset'; assetId: string }

export function setDragPayload(e: React.DragEvent, p: DragPayload): void {
  e.dataTransfer.setData(DRAG_MIME, JSON.stringify(p))
  e.dataTransfer.effectAllowed = 'copy'
}
export function getDragPayload(e: DragEvent | React.DragEvent): DragPayload | null {
  const raw = e.dataTransfer?.getData(DRAG_MIME)
  if (!raw) return null
  try { return JSON.parse(raw) as DragPayload } catch { return null }
}
