import type { Asset } from '@shared/library'
import type { ImageElement, Segment } from '@shared/scene'
import { makeImage, emptyMeta } from '@shared/elements'
import { categoryLabel } from '@shared/taxonomy'
import { fitContain } from '@shared/geometry'
import { pageSizeMm } from '@shared/units'
import { useBoard } from '@renderer/stores/boardStore'
import { useAssets } from '@renderer/stores/assetStore'
import { api } from '@renderer/lib/api'

const DEFAULT_SIZE: Partial<Record<Segment, number>> = { materials: 45, furniture: 75, lighting: 55, decor: 50, inspiration: 160, logo: 50 }

/** Build an image element for a library asset (aspect-correct; materials default to square swatches). */
export function elementForAsset(a: Asset, at?: { x: number; y: number }): ImageElement {
  const max = DEFAULT_SIZE[a.segment] ?? 60
  const square = a.segment === 'materials'
  const { w, h } = square ? { w: max, h: max } : fitContain(a.width || 800, a.height || 800, max, max)
  const el = makeImage(a.id, a.name, a.segment, {
    w, h,
    meta: emptyMeta({ code: a.code, supplier: a.supplier, finish: a.finish || a.attrs.finish || '', category: [a.segment, a.category, a.subcategory].filter(Boolean).join('/'), colorTemp: (a.attrs.colorTemp ?? '') as ImageElement['meta']['colorTemp'], notes: '' }),
    glow: false
  })
  if (at) { el.x = at.x - w / 2; el.y = at.y - h / 2 }
  return el
}

export function placeAssets(assets: Asset[], at?: { x: number; y: number }): void {
  if (!assets.length) return
  useAssets.getState().put(assets)
  const scene = useBoard.getState().scene
  const page = pageSizeMm(scene.orientation)
  const els = assets.map((a, i) => {
    const el = elementForAsset(a)
    const cx = at ? at.x + i * 8 : page.w / 2 + ((scene.elements.length + i) % 6) * 6
    const cy = at ? at.y + i * 8 : page.h / 2 + ((scene.elements.length + i) % 6) * 6
    return { ...el, x: cx - el.w / 2, y: cy - el.h / 2 }
  })
  useBoard.getState().add(els, assets.length === 1 ? `Add ${assets[0]!.name}` : `Add ${assets.length} items`)
  void api('assets:markUsed', assets.map((a) => a.id))
}

export const assetLabel = (a: Asset): string => categoryLabel(a.segment, a.category, a.subcategory)
