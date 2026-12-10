import path from 'node:path'
import type { DB } from '../db/connection'
import type { DataPaths } from '../storage/dataFolder'
import type { Asset } from '@shared/library'
import type { ImportLibraryResult } from '@shared/ipc'
export type { ImportLibraryResult }
import { rowToAsset } from '../db/repos/assets'
import { nowIso } from '../db/util'
import { openZip, writeZip } from './zip'
import { mergeAssets } from './rdsmood'
import { z } from 'zod'
import { listCustomSegments, mergeCustomSegments } from '../db/repos/imports'
import type { CustomSegment } from '@shared/library'

export const RDSLIB_FORMAT = 'rdslib'
export const RDSLIB_VERSION = 1
interface Manifest { format: string; version: number; appVersion: string; exportedAt: string; assets: number }
interface LibData { assets: Asset[]; palettes: Record<string, unknown>[]; brandKit: string | null; customSegments?: CustomSegment[] }

/** Export the office library (imported items, saved palettes, brand kit) to a .rdslib zip. Placeholders are built into every install. */
export async function exportLibrary(db: DB, paths: DataPaths, out: string, appVersion: string, o: { includePlaceholders?: boolean } = {}): Promise<{ assets: number; missing: string[] }> {
  const assets = (db.prepare(`SELECT * FROM assets ${o.includePlaceholders ? '' : 'WHERE is_placeholder=0'} ORDER BY created_at`).all() as Parameters<typeof rowToAsset>[0][]).map(rowToAsset)
  const palettes = db.prepare('SELECT * FROM palettes WHERE is_preset=0').all() as Record<string, unknown>[]
  const kit = db.prepare("SELECT data_json FROM brand_kit WHERE id='default'").get() as { data_json: string } | undefined
  const manifest: Manifest = { format: RDSLIB_FORMAT, version: RDSLIB_VERSION, appVersion, exportedAt: nowIso(), assets: assets.length }
  const data: LibData = { assets, palettes, brandKit: kit?.data_json ?? null, customSegments: listCustomSegments(db) }
  const { missing } = await writeZip(out, [
    { name: 'manifest.json', data: JSON.stringify(manifest, null, 2) },
    { name: 'library.json', data: JSON.stringify(data) },
    ...assets.flatMap((a) => [
      { name: `files/library/${a.fileRel}`, file: path.join(paths.library, a.fileRel) },
      { name: `files/thumbs/${a.thumbRel}`, file: path.join(paths.thumbs, a.thumbRel) },
      ...(a.previewRel ? [{ name: `files/thumbs/${a.previewRel}`, file: path.join(paths.thumbs, a.previewRel) }] : [])
    ])
  ])
  return { assets: assets.length, missing }
}


/** Merge a .rdslib into this library: duplicates (same id or same file hash) are skipped; palettes added; brand kit only if none is set here. */
export async function importLibrary(db: DB, paths: DataPaths, file: string): Promise<ImportLibraryResult> {
  const zip = await openZip(file)
  try {
    if (!zip.has('manifest.json') || !zip.has('library.json')) throw new Error('This file is not an RDS library (.rdslib).')
    const m = await zip.readJson<Manifest>('manifest.json')
    if (m.format !== RDSLIB_FORMAT) throw new Error('This file is not an RDS library (.rdslib).')
    if (m.version > RDSLIB_VERSION) throw new Error('This library was made by a newer version of RDS Moodboard Studio. Please update the app.')
    const d = await zip.readJson<LibData>('library.json')
    const palettesIn = z.array(z.object({ id: z.string().max(100), name: z.string().max(500), colors_json: z.string().max(100_000), theme: z.string().max(200).default(''), created_at: z.string().max(100) })).safeParse(d?.palettes ?? [])
    if (!palettesIn.success || (d.brandKit != null && typeof d.brandKit !== 'string')) throw new Error('This library file is damaged.')
    const segs = z.array(z.object({ key: z.string().max(80), name: z.string().max(200) })).safeParse(d.customSegments ?? [])
    if (!segs.success) throw new Error('This library file is damaged.')
    mergeCustomSegments(db, segs.data) // before the assets, so custom-segment items have their segment
    const { added, reused } = await mergeAssets(db, paths, zip, d.assets)
    let palettes = 0
    const pst = db.prepare('INSERT OR IGNORE INTO palettes (id,name,colors_json,theme,is_preset,created_at) VALUES (@id,@name,@colors_json,@theme,0,@created_at)')
    for (const p of palettesIn.data) palettes += pst.run(p).changes
    let brandKit = false
    if (d.brandKit && !db.prepare("SELECT 1 FROM brand_kit WHERE id='default'").get()) {
      db.prepare("INSERT INTO brand_kit (id,data_json,updated_at) VALUES ('default',?,?)").run(d.brandKit, nowIso()); brandKit = true
    }
    return { added, duplicates: reused, palettes, brandKit }
  } finally { zip.close() }
}
