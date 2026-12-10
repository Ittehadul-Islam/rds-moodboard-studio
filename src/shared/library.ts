import type { Mapping } from './folderMapper'
import type { Segment } from './scene'

/** Library item as seen by the renderer. `fileRel`/`thumbRel` are relative to data/library and data/thumbs. */
export interface Asset {
  id: string
  segment: Segment
  category: string
  subcategory: string
  style: string
  name: string
  code: string
  supplier: string
  color: string
  finish: string
  size: string
  tags: string[]
  price: number | null
  fileRel: string
  thumbRel: string
  /** 1600px canvas rendition (empty = use original, e.g. SVG) */
  previewRel: string
  attrs: Record<string, string>
  sha256: string | null
  width: number
  height: number
  mime: string
  isPlaceholder: boolean
  favorite: boolean
  hidden: boolean
  lastUsedAt: string | null
  createdAt: string
  updatedAt: string
}

export type AssetMetaPatch = Partial<Pick<Asset, 'name' | 'code' | 'supplier' | 'color' | 'finish' | 'size' | 'tags' | 'price' | 'style' | 'segment' | 'category' | 'subcategory' | 'favorite' | 'hidden' | 'attrs'>>

/** URL scheme served by the main process (cache-busted by updatedAt so "replace image" refreshes boards). */
export const assetUrl = (a: Pick<Asset, 'fileRel' | 'updatedAt'>): string => `rds-asset://lib/${encodeURI(a.fileRel)}?v=${encodeURIComponent(a.updatedAt)}`
/** What the canvas draws: the preview rendition when present, else the original. */
export const previewUrl = (a: Pick<Asset, 'fileRel' | 'previewRel' | 'updatedAt'>): string =>
  a.previewRel ? `rds-asset://thumb/${encodeURI(a.previewRel)}?v=${encodeURIComponent(a.updatedAt)}` : assetUrl(a)
export const thumbUrl = (a: Pick<Asset, 'thumbRel' | 'updatedAt'>): string => `rds-asset://thumb/${encodeURI(a.thumbRel)}?v=${encodeURIComponent(a.updatedAt)}`

export interface AssetQuery {
  segment?: Segment
  category?: string
  subcategory?: string
  style?: string
  attrs?: Record<string, string>
  search?: string
  favoritesOnly?: boolean
  recentOnly?: boolean
  includeHidden?: boolean
  hidePlaceholders?: boolean
  limit?: number
  offset?: number
}

export interface AssetPage { items: Asset[]; total: number }

/** Processed image, produced in the renderer (decode/thumb/hash), persisted by main. */
export interface ProcessedImage {
  /** image bytes (read via assets:readFile, dropped or pasted) — the main process never reads a path given by the renderer here */
  bytes?: Uint8Array
  fileName: string
  ext: string
  sha256: string
  width: number
  height: number
  mime: string
  thumb: Uint8Array | null
  preview: Uint8Array | null
  color: string
}

/** One import (files, a folder or a paste), so a mistaken import can be removed in one go. */
export interface ImportBatch { id: string; label: string; createdAt: string; count: number }
export interface CustomSegment { key: string; name: string }

export interface ImportTarget { segment: Segment; category: string; subcategory?: string; style?: string; attrs?: Record<string, string>; name?: string }
export interface ImportResult { created: Asset[]; duplicates: { fileName: string; existing: Asset }[]; failed: { fileName: string; error: string }[] }

export interface FolderScanRow { relPath: string; absPath: string; size: number; mapping: Mapping }
