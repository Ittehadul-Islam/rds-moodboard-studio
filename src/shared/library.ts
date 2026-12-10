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

export type AssetMetaPatch = Partial<Pick<Asset, 'name' | 'code' | 'supplier' | 'color' | 'finish' | 'size' | 'tags' | 'price' | 'style' | 'segment' | 'category' | 'subcategory' | 'favorite' | 'hidden'>>

/** URL scheme served by the main process (cache-busted by updatedAt so "replace image" refreshes boards). */
export const assetUrl = (a: Pick<Asset, 'fileRel' | 'updatedAt'>): string => `rds-asset://lib/${encodeURI(a.fileRel)}?v=${encodeURIComponent(a.updatedAt)}`
export const thumbUrl = (a: Pick<Asset, 'thumbRel' | 'updatedAt'>): string => `rds-asset://thumb/${encodeURI(a.thumbRel)}?v=${encodeURIComponent(a.updatedAt)}`
