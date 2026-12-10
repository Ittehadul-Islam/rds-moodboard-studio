import type { Asset } from '@shared/library'
import type { ImageElement, Segment } from '@shared/scene'
import { makeImage, emptyMeta } from '@shared/elements'
import { categoryLabel, findCategory } from '@shared/taxonomy'
import { addCustomSection, boardLayout, placeInLayout, replaceElement } from '@shared/slots'
import { MAX_CUSTOM_SECTIONS } from '@shared/templates'
import { toast } from '@renderer/components/ui/toast'
import { aspectOf } from '@renderer/features/templates/themeFlow'
import { fitContain } from '@shared/geometry'
import { pageSizeMm } from '@shared/units'
import { useBoard } from '@renderer/stores/boardStore'
import { useAssets } from '@renderer/stores/assetStore'
import { api } from '@renderer/lib/api'

const DEFAULT_SIZE: Partial<Record<Segment, number>> = { materials: 45, furniture: 75, lighting: 55, decor: 50, inspiration: 160, logo: 50, custom: 55 }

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

const aspect = (a: Asset): number | null => (a.width && a.height ? a.width / a.height : null)

/**
 * Add library items to the board. On a templated board each item goes into its section (an empty slot, the selected
 * item, a sample, or the longest-standing item there) at the slot's size; custom-segment items add their section to
 * the layout first. Boards without a template, or a drop outside any slot, place the item freely.
 */
export function placeAssets(assets: Asset[], at?: { x: number; y: number }): void {
  if (!assets.length) return
  useAssets.getState().put(assets)
  const st = useBoard.getState()
  let scene = st.scene
  const free: Asset[] = []
  const notes: string[] = []
  let lastId: string | null = null
  const isPlaceholder = (id: string): boolean => !!useAssets.getState().byId[id]?.isPlaceholder
  for (const [i, a] of assets.entries()) {
    if (a.segment === 'custom' && boardLayout(scene) && !scene.customSections.some((c) => c.key === a.category)) {
      if (scene.customSections.length < MAX_CUSTOM_SECTIONS) {
        const name = findCategory('custom', a.category)?.label ?? a.category
        scene = addCustomSection(scene, { key: a.category, name }, aspectOf)
        notes.push(`added the “${name}” section`)
      }
    }
    const el = elementForAsset(a)
    const r = placeInLayout(scene, el, aspect(a), { at: at && { x: at.x + i * 8, y: at.y + i * 8 }, selectedId: i === 0 && !at ? st.selection[0] : undefined, isPlaceholder })
    if (!r) { free.push(a); continue }
    scene = r.scene; lastId = r.elementId
    notes.push(r.mode === 'replaced' ? `replaced ${r.replacedName}` : `placed in ${sectionName(r.slot.role, r.slot.key)}`)
  }
  const page = pageSizeMm(scene.orientation)
  const freeEls = free.map((a, i) => {
    const el = elementForAsset(a)
    const cx = at ? at.x + i * 8 : page.w / 2 + ((scene.elements.length + i) % 6) * 6
    const cy = at ? at.y + i * 8 : page.h / 2 + ((scene.elements.length + i) % 6) * 6
    return { ...el, x: cx - el.w / 2, y: cy - el.h / 2 }
  })
  const label = assets.length === 1 ? `Add ${assets[0]!.name}` : `Add ${assets.length} items`
  if (scene !== st.scene) {
    // slot items and any free ones in one undo step
    st.replaceScene(freeEls.length ? { ...scene, elements: [...scene.elements, ...freeEls] } : scene, label)
    if (freeEls.length) st.select(freeEls.map((e) => e.id)); else if (lastId) st.select([lastId])
    if (assets.length === 1 && notes.length) toast.info(assets[0]!.name, notes.join(', ').replace(/^./, (c) => c.toUpperCase()))
  } else if (freeEls.length) st.add(freeEls, label)
  void api('assets:markUsed', assets.map((a) => a.id))
}

/** Swap the library item shown by an element (keeps its slot / box, label and stacking). */
export function replaceWithAsset(elementId: string, a: Asset): void {
  useAssets.getState().put([a])
  const st = useBoard.getState()
  const old = st.scene.elements.find((e) => e.id === elementId)
  if (!old || old.kind !== 'image') return
  st.replaceScene(replaceElement(st.scene, elementId, elementForAsset(a), aspect(a)), `Replace ${old.name}`)
  st.select([elementId])
  void api('assets:markUsed', [a.id])
}

const SECTION: Record<string, string> = { hero: 'Hero', inspiration: 'Inspiration', furniture: 'Furniture', lighting: 'Lighting', decor: 'Decor', materials: 'Materials', flooring: 'Flooring', wall: 'Wall treatment', ceiling: 'Ceiling', fabric: 'Fabrics', finish: 'Finishes', key: 'Key elements', logo: 'Logo' }
const sectionName = (role: string, key?: string): string => (role === 'custom' ? findCategory('custom', key ?? '')?.label ?? 'custom section' : SECTION[role] ?? role)

export const assetLabel = (a: Asset): string => categoryLabel(a.segment, a.category, a.subcategory)
