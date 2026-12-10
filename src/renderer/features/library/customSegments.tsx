import { create } from 'zustand'
import { LayoutTemplate, Pencil, Plus, Trash2 } from 'lucide-react'
import type { CustomSegment } from '@shared/library'
import { setCustomSegments } from '@shared/taxonomy'
import { addCustomSection, itemsInSection, removeCustomSection } from '@shared/slots'
import { MAX_CUSTOM_SECTIONS } from '@shared/templates'
import { api, useQuery } from '@renderer/lib/api'
import { useBoard } from '@renderer/stores/boardStore'
import { Button } from '@renderer/components/ui/button'
import { Tip } from '@renderer/components/ui/misc'
import { confirmDialog, promptDialog } from '@renderer/components/ui/confirm'
import { toast } from '@renderer/components/ui/toast'
import { cn } from '@renderer/lib/utils'
import { aspectOf } from '@renderer/features/templates/themeFlow'
import { useLibraryEvents } from './libraryEvents'
import { usePicker } from './AssetPicker'

/** The office's custom segments (e.g. "Sanitary Ware"), shared by the sidebar, pickers, Library Manager and exports. */
export const useCustomSegments = create<{ list: CustomSegment[]; load: () => Promise<void> }>((set) => ({
  list: [],
  load: async () => {
    const list = await api('customSegments:list').catch(() => [] as CustomSegment[]) // older read-only database: none yet
    setCustomSegments(list)
    set({ list })
    useLibraryEvents.getState().bump()
  }
}))

export async function createCustomSegment(): Promise<CustomSegment | null> {
  const name = await promptDialog({ title: 'New custom segment', initial: '', placeholder: 'e.g. Sanitary Ware, Wallpaper, Kitchen Appliances', confirmLabel: 'Create' })
  if (!name?.trim()) return null
  try {
    const seg = await api('customSegments:create', name)
    await useCustomSegments.getState().load()
    return seg
  } catch (e) { toast.error('Could not create the segment', (e as Error).message); return null }
}

/** Put a custom segment on the board as its own section; the template makes room for it. */
export function addSectionToBoard(seg: CustomSegment): void {
  const st = useBoard.getState()
  if (!st.scene.templateId) { toast.info('Apply a layout template first', 'Custom sections are fitted into a template. Without one, add items freely from the segment.'); return }
  if (st.scene.customSections.length >= MAX_CUSTOM_SECTIONS) { toast.info(`Up to ${MAX_CUSTOM_SECTIONS} custom sections per moodboard`); return }
  st.replaceScene(addCustomSection(st.scene, seg, aspectOf), `Add section ${seg.name}`)
}
export async function removeSectionFromBoard(seg: CustomSegment): Promise<void> {
  const st = useBoard.getState()
  const items = itemsInSection(st.scene, seg.key)
  if (items.length && !(await confirmDialog({ title: `Remove the “${seg.name}” section?`, body: `Its ${items.length} item${items.length === 1 ? '' : 's'} will be removed from this moodboard (Ctrl+Z brings them back). The layout returns to the template's own composition.`, confirmLabel: 'Remove section', danger: true }))) return
  st.replaceScene(removeCustomSection(st.scene, seg.key, aspectOf), `Remove section ${seg.name}`)
}

/** Sidebar section: the custom segments, each with its library pop-up and an "on this page" toggle. */
export function CustomSegmentsPanel(): React.JSX.Element {
  const list = useCustomSegments((s) => s.list)
  const onPage = useBoard((s) => s.scene.customSections)
  const hasTemplate = useBoard((s) => !!s.scene.templateId)
  const open = usePicker((s) => s.open)
  const active = usePicker((s) => s.target)
  const version = useLibraryEvents((s) => s.version)
  const counts = useQuery(() => api('assets:counts', 'custom'), [version])
  const rename = async (c: CustomSegment): Promise<void> => {
    const name = await promptDialog({ title: 'Rename segment', initial: c.name, confirmLabel: 'Rename' })
    if (!name?.trim()) return
    try { await api('customSegments:rename', c.key, name); await useCustomSegments.getState().load() } catch (e) { toast.error('Could not rename', (e as Error).message); return }
    const st = useBoard.getState()
    if (st.scene.customSections.some((x) => x.key === c.key)) {
      const scene = { ...st.scene, customSections: st.scene.customSections.map((x) => (x.key === c.key ? { ...x, name: name.trim() } : x)), elements: st.scene.elements.map((e) => (e.id === `tpl-c-${c.key}` && e.kind === 'text' ? { ...e, text: name.trim().toUpperCase(), name: name.trim() } : e)) }
      st.replaceScene(scene, 'Rename section')
    }
  }
  const remove = async (c: CustomSegment): Promise<void> => {
    if (!(await confirmDialog({ title: `Delete the segment “${c.name}”?`, body: 'Only empty segments can be deleted. Boards that show it keep their section until you remove it there.', confirmLabel: 'Delete', danger: true }))) return
    try { await api('customSegments:delete', c.key); await useCustomSegments.getState().load() } catch (e) { toast.error('Could not delete', (e as Error).message) }
  }
  return (
    <div className="px-2" data-testid="custom-segments">
      {list.length === 0 && <p className="px-1 pb-2 text-[11.5px] leading-snug text-ink-3">Need something the standard segments don't cover — sanitary ware, wallpaper, appliances? Create a segment, import its items, and add it to the page: the template makes room for it.</p>}
      <ul className="space-y-0.5">
        {list.map((c) => {
          const shown = onPage.some((x) => x.key === c.key)
          return (
            <li key={c.key} className={cn('group flex items-center gap-1 rounded-md pr-1 hover:bg-paper-2', active?.segment === 'custom' && active.category === c.key && 'bg-brass-soft')}>
              <button data-testid={`cat-custom-${c.key}`} className="flex h-8 min-w-0 flex-1 items-center px-2.5 text-left text-[12.5px]" onClick={() => open({ segment: 'custom', category: c.key })}>
                <span className="flex-1 truncate">{c.name}</span><span className="text-[11px] text-ink-3">{counts.data?.[c.key] ?? 0}</span>
              </button>
              <Tip label={shown ? 'Remove this section from the page' : hasTemplate ? 'Add as a section on this page (the template makes room)' : 'Apply a layout template first'}>
                <button aria-label={shown ? 'Remove section from page' : 'Add section to page'} data-testid={`custom-onpage-${c.key}`} onClick={() => (shown ? void removeSectionFromBoard(c) : addSectionToBoard(c))}
                  className={cn('grid size-6 place-items-center rounded [&_svg]:size-3.5', shown ? 'bg-brass text-white' : 'text-ink-3 hover:text-ink')}><LayoutTemplate /></button>
              </Tip>
              <button aria-label="Rename segment" onClick={() => void rename(c)} className="hidden size-6 place-items-center rounded text-ink-3 hover:text-ink group-hover:grid [&_svg]:size-3.5"><Pencil /></button>
              <button aria-label="Delete segment" onClick={() => void remove(c)} className="hidden size-6 place-items-center rounded text-ink-3 hover:text-danger group-hover:grid [&_svg]:size-3.5"><Trash2 /></button>
            </li>
          )
        })}
      </ul>
      <Button size="sm" variant="outline" className="mt-1.5 w-full" data-testid="custom-segment-new" onClick={async () => { const s = await createCustomSegment(); if (s) open({ segment: 'custom', category: s.key }) }}><Plus />New custom segment</Button>
    </div>
  )
}
