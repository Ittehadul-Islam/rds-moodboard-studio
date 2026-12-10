import type { BoardElement, Segment } from './scene'

/** Layer groups = segments, ordered by each segment's top-most element (D-15). Items listed top → bottom. */
export function layerGroups(elements: BoardElement[]): { segment: Segment; items: BoardElement[] }[] {
  const map = new Map<Segment, { top: number; items: BoardElement[] }>()
  elements.forEach((e, i) => { const g = map.get(e.segment) ?? { top: -1, items: [] }; g.top = Math.max(g.top, i); g.items.push(e); map.set(e.segment, g) })
  return [...map.entries()].sort((a, b) => b[1].top - a[1].top).map(([segment, g]) => ({ segment, items: [...g.items].reverse() }))
}
