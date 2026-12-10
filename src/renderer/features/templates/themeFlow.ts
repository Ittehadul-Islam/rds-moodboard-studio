import type { Scene } from '@shared/scene'
import type { ThemeDef } from '@shared/themes'
import type { Asset } from '@shared/library'
import { applyTheme, fillSlots, suggestionPlan, type ThemeApplyOptions } from '@shared/themeApply'
import { applyTemplate, styleFallbacks, type Slot, type TemplateDef } from '@shared/templates'
import { useBoard } from '@renderer/stores/boardStore'
import { useAssets } from '@renderer/stores/assetStore'
import { api } from '@renderer/lib/api'

export const aspectOf = (id: string): number | null => {
  const a = useAssets.getState().byId[id]
  return a && a.width && a.height ? a.width / a.height : null
}

/** Pull one library item per empty slot (distinct, theme-guided) and drop them into the scene. */
export async function suggestInto(scene: Scene, emptySlots: Slot[], theme: ThemeDef): Promise<{ scene: Scene; added: number }> {
  const used = new Set(scene.elements.flatMap((e) => (e.kind === 'image' ? [e.assetId] : [])))
  const cache = new Map<string, Asset[]>()
  const fills: { slot: Slot; asset: Asset }[] = []
  for (const { slot, query } of suggestionPlan(emptySlots, theme)) {
    const key = JSON.stringify(query)
    if (!cache.has(key)) {
      // most specific first: category + theme style → category → whole segment
      const seg = query.segment as Asset['segment']
      const tries = [
        ...(query.category && query.style ? [query.style, ...styleFallbacks(query.style)].map((style) => ({ segment: seg, category: query.category, style })) : []),
        ...(query.category ? [{ segment: seg, category: query.category }] : []),
        { segment: seg }
      ]
      let items: Asset[] = []
      for (const q of tries) {
        const page = await api('assets:list', { ...q, limit: 40 })
        items = [...items, ...page.items.filter((a) => !items.some((b) => b.id === a.id))]
        if (items.some((a) => !used.has(a.id))) break
      }
      cache.set(key, items)
    }
    const pick = cache.get(key)!.find((a) => !used.has(a.id))
    if (pick) { used.add(pick.id); fills.push({ slot, asset: pick }) }
  }
  useAssets.getState().put(fills.map((f) => f.asset))
  return { scene: fillSlots(scene, fills), added: fills.length }
}

export async function runTheme(theme: ThemeDef, opts: ThemeApplyOptions): Promise<{ placed: number; added: number }> {
  const cur = useBoard.getState().scene
  const r = applyTheme(cur, theme, opts, aspectOf)
  let scene = r.scene, added = 0
  if (opts.template && opts.materials) ({ scene, added } = await suggestInto(scene, r.emptySlots, theme))
  useBoard.getState().replaceScene(scene, `Theme: ${theme.name}`)
  return { placed: r.placed, added }
}

export async function runTemplate(tpl: TemplateDef, theme: ThemeDef, fill: boolean): Promise<{ placed: number; added: number; leftover: number }> {
  const cur = useBoard.getState().scene
  const r = applyTemplate(cur, tpl, theme, aspectOf)
  let scene = r.scene, added = 0
  if (fill) ({ scene, added } = await suggestInto(scene, r.emptySlots, theme))
  useBoard.getState().replaceScene(scene, `Template: ${tpl.name}`)
  return { placed: r.placed, added, leftover: r.unplaced.length }
}
