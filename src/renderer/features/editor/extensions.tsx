import type { ReactNode, RefObject } from 'react'
import type { BoardMeta } from '@shared/types'
import type { CanvasHandle } from './CanvasView'
import type { DragPayload } from './dragData'

/** Hook points later milestones plug into (library sidebar, external paste/drop, export & present buttons). */
export interface EditorExtensions {
  leftPanel?: (canvas: RefObject<CanvasHandle | null>) => ReactNode
  toolbarRight?: (board: BoardMeta, canvas: RefObject<CanvasHandle | null>) => ReactNode
  pasteExternal?: (e: ClipboardEvent, canvas: CanvasHandle | null) => boolean
  onDrop?: (e: React.DragEvent, payload: DragPayload | null, pagePt: { x: number; y: number }) => Promise<void> | void
  /** open the library pop-up to swap the item an image element shows */
  replaceElement?: (elementId: string) => void
}
export const editorExtensions: EditorExtensions = {}
