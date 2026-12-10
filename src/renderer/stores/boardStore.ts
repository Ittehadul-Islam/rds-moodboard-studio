import { create } from 'zustand'
import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer'
import { nanoid } from 'nanoid'
import type { BoardElement, Scene } from '@shared/scene'
import { emptyScene } from '@shared/scene'
import { align, distribute, type AlignMode } from '@shared/geometry'
import { pageSizeMm, type Orientation } from '@shared/units'

enablePatches()

export const HISTORY_LIMIT = 200

interface HistoryEntry { label: string; redo: Patch[]; undo: Patch[]; key?: string; at: number }

export interface BoardState {
  boardId: string | null
  scene: Scene
  selection: string[]
  past: HistoryEntry[]
  future: HistoryEntry[]
  /** increments on every scene change; autosave compares against savedRevision */
  revision: number
  savedRevision: number
  clipboard: BoardElement[]

  load: (boardId: string, scene: Scene) => void
  /** Apply a mutation as one undoable step. Same `coalesceKey` within 800 ms merges into the previous step (e.g. slider drags). */
  commit: (label: string, recipe: (d: Draft<Scene>) => void, coalesceKey?: string) => void
  undo: () => void
  redo: () => void
  markSaved: (rev: number) => void

  select: (ids: string[], additive?: boolean) => void
  selectAll: () => void
  add: (els: BoardElement[], label?: string) => void
  update: (id: string, patch: Partial<BoardElement>, coalesceKey?: string) => void
  updateMany: (patches: { id: string; patch: Partial<BoardElement> }[], label?: string, coalesceKey?: string) => void
  remove: (ids?: string[]) => void
  duplicate: (ids?: string[]) => void
  copy: () => void
  cut: () => void
  paste: () => void
  nudge: (dx: number, dy: number) => void
  reorder: (op: 'forward' | 'backward' | 'front' | 'back') => void
  moveTo: (id: string, index: number) => void
  group: () => void
  ungroup: () => void
  toggleLock: (ids?: string[]) => void
  toggleHidden: (id: string) => void
  alignSel: (mode: AlignMode) => void
  distributeSel: (axis: 'h' | 'v') => void
  setOrientation: (o: Orientation) => void
  setBackground: (c: string) => void
  replaceScene: (s: Scene, label: string) => void
}

export const newElementId = (): string => nanoid(10)

const sel = (s: BoardState, ids?: string[]): string[] => ids ?? s.selection

/** Expand ids to include every member of their groups. */
export function expandGroups(scene: Scene, ids: string[]): string[] {
  const groups = new Set(scene.elements.filter((e) => ids.includes(e.id) && e.groupId).map((e) => e.groupId))
  return scene.elements.filter((e) => ids.includes(e.id) || (e.groupId && groups.has(e.groupId))).map((e) => e.id)
}

export const useBoard = create<BoardState>((set, get) => {
  const commit: BoardState['commit'] = (label, recipe, key) => {
    const s = get()
    const [next, redo, undo] = produceWithPatches(s.scene, recipe)
    if (redo.length === 0) return
    const now = Date.now()
    const last = s.past[s.past.length - 1]
    let past: HistoryEntry[]
    if (key && last && last.key === key && now - last.at < 800) {
      past = [...s.past.slice(0, -1), { label, key, at: now, redo: [...last.redo, ...redo], undo: [...undo, ...last.undo] }]
    } else {
      past = [...s.past, { label, key, at: now, redo, undo }].slice(-HISTORY_LIMIT)
    }
    const alive = new Set(next.elements.map((e) => e.id))
    set({ scene: next, past, future: [], revision: s.revision + 1, selection: s.selection.filter((id) => alive.has(id)) })
  }

  return {
    boardId: null,
    scene: emptyScene(),
    selection: [],
    past: [],
    future: [],
    revision: 0,
    savedRevision: 0,
    clipboard: [],

    load: (boardId, scene) => set({ boardId, scene, selection: [], past: [], future: [], revision: 0, savedRevision: 0 }),
    commit,
    undo: () => {
      const s = get(); const e = s.past[s.past.length - 1]; if (!e) return
      const scene = applyPatches(s.scene, e.undo)
      const alive = new Set(scene.elements.map((x) => x.id))
      set({ scene, past: s.past.slice(0, -1), future: [...s.future, e], revision: s.revision + 1, selection: s.selection.filter((id) => alive.has(id)) })
    },
    redo: () => {
      const s = get(); const e = s.future[s.future.length - 1]; if (!e) return
      const scene = applyPatches(s.scene, e.redo)
      const alive = new Set(scene.elements.map((x) => x.id))
      set({ scene, future: s.future.slice(0, -1), past: [...s.past, { ...e, key: undefined }], revision: s.revision + 1, selection: s.selection.filter((id) => alive.has(id)) })
    },
    markSaved: (rev) => set({ savedRevision: rev }),

    select: (ids, additive) => {
      const s = get()
      const expanded = expandGroups(s.scene, ids)
      if (!additive) return set({ selection: expanded })
      const cur = new Set(s.selection)
      const allIn = expanded.every((id) => cur.has(id))
      set({ selection: allIn ? s.selection.filter((id) => !expanded.includes(id)) : [...new Set([...s.selection, ...expanded])] })
    },
    selectAll: () => set({ selection: get().scene.elements.filter((e) => !e.locked && !e.hidden).map((e) => e.id) }),

    add: (els, label = 'Add') => {
      commit(label, (d) => { d.elements.push(...(els as Draft<BoardElement>[])) })
      set({ selection: els.map((e) => e.id) })
    },
    update: (id, patch, key) => commit('Edit', (d) => {
      const e = d.elements.find((x) => x.id === id); if (e) Object.assign(e, patch)
    }, key),
    updateMany: (patches, label = 'Edit', key) => commit(label, (d) => {
      for (const p of patches) { const e = d.elements.find((x) => x.id === p.id); if (e) Object.assign(e, p.patch) }
    }, key),
    remove: (ids) => {
      const s = get(); const del = new Set(sel(s, ids).filter((id) => !s.scene.elements.find((e) => e.id === id)?.locked))
      if (!del.size) return
      commit('Delete', (d) => {
        d.elements = d.elements.filter((e) => !del.has(e.id))
        const used = new Set(d.elements.map((e) => e.groupId).filter(Boolean))
        d.groups = d.groups.filter((g) => used.has(g.id)) // no orphan group entries
      })
      set({ selection: [] })
    },
    duplicate: (ids) => {
      const s = get(); const src = s.scene.elements.filter((e) => sel(s, ids).includes(e.id))
      if (!src.length) return
      const gmap = new Map<string, string>()
      const copies = src.map((e) => {
        const groupId = e.groupId ? (gmap.get(e.groupId) ?? (gmap.set(e.groupId, nanoid(8)).get(e.groupId)!)) : null
        return { ...structuredClone(e), id: newElementId(), x: e.x + 5, y: e.y + 5, locked: false, groupId }
      })
      commit('Duplicate', (d) => {
        d.elements.push(...(copies as Draft<BoardElement>[]))
        for (const [, g] of gmap) d.groups.push({ id: g, name: 'Group' })
      })
      set({ selection: copies.map((c) => c.id) })
    },
    copy: () => { const s = get(); set({ clipboard: structuredClone(s.scene.elements.filter((e) => s.selection.includes(e.id))) }) },
    cut: () => { get().copy(); get().remove() },
    paste: () => {
      const clip = get().clipboard; if (!clip.length) return
      const copies = clip.map((e) => ({ ...structuredClone(e), id: newElementId(), x: e.x + 5, y: e.y + 5, groupId: null, locked: false }))
      get().add(copies, 'Paste')
      set({ clipboard: copies }) // successive pastes cascade
    },
    nudge: (dx, dy) => {
      const s = get(); const ids = s.selection.filter((id) => !s.scene.elements.find((e) => e.id === id)?.locked)
      if (!ids.length) return
      commit('Move', (d) => { for (const e of d.elements) if (ids.includes(e.id)) { e.x += dx; e.y += dy } }, 'nudge')
    },
    reorder: (op) => {
      const s = get(); const ids = new Set(s.selection); if (!ids.size) return
      commit('Arrange', (d) => {
        const els = d.elements
        if (op === 'front') d.elements = [...els.filter((e) => !ids.has(e.id)), ...els.filter((e) => ids.has(e.id))]
        else if (op === 'back') d.elements = [...els.filter((e) => ids.has(e.id)), ...els.filter((e) => !ids.has(e.id))]
        else if (op === 'forward') { for (let i = els.length - 2; i >= 0; i--) if (ids.has(els[i]!.id) && !ids.has(els[i + 1]!.id)) [els[i], els[i + 1]] = [els[i + 1]!, els[i]!] }
        else { for (let i = 1; i < els.length; i++) if (ids.has(els[i]!.id) && !ids.has(els[i - 1]!.id)) [els[i], els[i - 1]] = [els[i - 1]!, els[i]!] }
      })
    },
    moveTo: (id, index) => commit('Arrange', (d) => {
      const from = d.elements.findIndex((e) => e.id === id); if (from < 0) return
      const [el] = d.elements.splice(from, 1)
      d.elements.splice(Math.max(0, Math.min(index, d.elements.length)), 0, el!)
    }),
    group: () => {
      const s = get(); if (s.selection.length < 2) return
      const gid = nanoid(8)
      commit('Group', (d) => {
        d.groups.push({ id: gid, name: `Group ${d.groups.length + 1}` })
        for (const e of d.elements) if (s.selection.includes(e.id)) e.groupId = gid
      })
    },
    ungroup: () => {
      const s = get()
      const gids = new Set(s.scene.elements.filter((e) => s.selection.includes(e.id) && e.groupId).map((e) => e.groupId!))
      if (!gids.size) return
      commit('Ungroup', (d) => {
        for (const e of d.elements) if (e.groupId && gids.has(e.groupId)) e.groupId = null
        d.groups = d.groups.filter((g) => !gids.has(g.id))
      })
    },
    toggleLock: (ids) => {
      const s = get(); const t = sel(s, ids); if (!t.length) return
      const lock = !s.scene.elements.filter((e) => t.includes(e.id)).every((e) => e.locked)
      commit(lock ? 'Lock' : 'Unlock', (d) => { for (const e of d.elements) if (t.includes(e.id)) e.locked = lock })
    },
    toggleHidden: (id) => commit('Visibility', (d) => { const e = d.elements.find((x) => x.id === id); if (e) e.hidden = !e.hidden }),
    alignSel: (mode) => {
      const s = get(); const els = s.scene.elements.filter((e) => s.selection.includes(e.id) && !e.locked); if (!els.length) return
      const page = { x: 0, y: 0, ...pageSizeMm(s.scene.orientation) }
      const pos = align(els, mode, page)
      commit('Align', (d) => { els.forEach((e, i) => { const t = d.elements.find((x) => x.id === e.id)!; t.x = pos[i]!.x; t.y = pos[i]!.y }) })
    },
    distributeSel: (axis) => {
      const s = get(); const els = s.scene.elements.filter((e) => s.selection.includes(e.id) && !e.locked); if (els.length < 3) return
      const pos = distribute(els, axis)
      commit('Distribute', (d) => { els.forEach((e, i) => { const t = d.elements.find((x) => x.id === e.id)!; t.x = pos[i]!.x; t.y = pos[i]!.y }) })
    },
    setOrientation: (o) => {
      const s = get(); if (s.scene.orientation === o) return
      const from = pageSizeMm(s.scene.orientation), to = pageSizeMm(o)
      const sx = to.w / from.w, sy = to.h / from.h
      // Reflow positions proportionally; sizes keep aspect (scaled by the smaller factor).
      const k = Math.min(sx, sy)
      commit('Orientation', (d) => {
        d.orientation = o
        for (const e of d.elements) {
          const cx = (e.x + e.w / 2) * sx, cy = (e.y + e.h / 2) * sy
          e.w *= k; e.h *= k; e.x = cx - e.w / 2; e.y = cy - e.h / 2
          if (e.kind === 'text') e.fontSize *= k
        }
        // the template's slots and palette area move with the items, so slot placement keeps working
        if (d.layout) {
          for (const r of d.layout.slots) { const cx = (r.x + r.w / 2) * sx, cy = (r.y + r.h / 2) * sy; r.w *= k; r.h *= k; r.x = cx - r.w / 2; r.y = cy - r.h / 2 }
          const p = d.layout.palette
          if (p) { const cx = (p.x + p.w / 2) * sx, cy = (p.y + p.d / 2) * sy; p.w *= k; p.d *= k; p.x = cx - p.w / 2; p.y = cy - p.d / 2 }
        }
      })
    },
    setBackground: (c) => commit('Background', (d) => { d.background = c }, 'bg'),
    replaceScene: (scene, label) => commit(label, (d) => { Object.assign(d, structuredClone(scene)) })
  }
})
