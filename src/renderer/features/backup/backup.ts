import { api } from '@renderer/lib/api'
import { toast } from '@renderer/components/ui/toast'
import { confirmDialog } from '@renderer/components/ui/confirm'
import { useUi } from '@renderer/stores/uiStore'
import { useCustomSegments } from '@renderer/features/library/customSegments'

const base = (p: string): string => p.split(/[\\/]/).pop() ?? p

export async function backupProject(projectId: string): Promise<void> {
  try {
    const r = await api('backup:exportProject', projectId)
    if (!r) return
    toast.success('Project backed up', `${base(r.path)} · ${r.boards} moodboard(s), ${r.assets} image(s)${r.missing.length ? ` · ${r.missing.length} missing file(s) skipped` : ''}`)
  } catch (e) { toast.error('Backup failed', (e as Error).message) }
}

export async function importProjectFile(filePath?: string): Promise<void> {
  try {
    const r = await api('backup:importProject', filePath)
    if (!r) return
    await useCustomSegments.getState().load()
    toast.success(`Imported “${r.name}”`, `${r.boards} moodboard(s) · ${r.assetsAdded} new image(s), ${r.assetsReused} already in the library${r.renamed ? ' · imported as a copy' : ''}`)
    useUi.getState().navigate({ name: 'project', projectId: r.projectId })
  } catch (e) { toast.error('Could not import project', (e as Error).message) }
}

export async function exportLibraryFile(): Promise<void> {
  try {
    const r = await api('library:exportLib')
    if (!r) return
    toast.success('Library exported', `${base(r.path)} · ${r.assets} item(s)${r.missing.length ? ` · ${r.missing.length} missing file(s) skipped` : ''}`)
  } catch (e) { toast.error('Library export failed', (e as Error).message) }
}

export async function importLibraryFile(filePath?: string): Promise<void> {
  try {
    const r = await api('library:importLib', filePath)
    if (!r) return
    await useCustomSegments.getState().load()
    toast.success('Library imported', `${r.added} new item(s), ${r.duplicates} duplicate(s) skipped${r.palettes ? `, ${r.palettes} palette(s)` : ''}${r.brandKit ? ', brand kit' : ''}`)
  } catch (e) { toast.error('Could not import library', (e as Error).message) }
}

/** Opened from Explorer (file association): confirm, then import. */
export async function handleOpenedFile(p: string): Promise<void> {
  const lib = /\.rdslib$/i.test(p)
  const ok = await confirmDialog({ title: lib ? 'Import this library?' : 'Import this project?', body: `${base(p)}\n\n${lib ? 'New items are added to your library; duplicates are skipped.' : 'The project and its images are added to this PC.'}`, confirmLabel: 'Import' })
  if (!ok) return
  if (lib) await importLibraryFile(p); else await importProjectFile(p)
}
