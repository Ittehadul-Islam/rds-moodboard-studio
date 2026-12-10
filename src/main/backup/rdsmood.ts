import fs from 'node:fs'
import path from 'node:path'
import type { DB } from '../db/connection'
import type { DataPaths } from '../storage/dataFolder'
import type { Asset } from '@shared/library'
import type { ImportProjectResult } from '@shared/ipc'
export type { ImportProjectResult }
import { assetIdsInScene } from '../db/repos/boards'
import { findBySha, getAsset, getAssets, insertAsset } from '../db/repos/assets'
import { logHistory } from '../db/repos/history'
import { newId, nowIso } from '../db/util'
import { openZip, safeRel, writeZip, type ZipEntryIn } from './zip'
import { resolveInside } from '../storage/dataFolder'
import { deleteAsset } from '../library/store'
import { z } from 'zod'
import { SEGMENTS } from '@shared/scene'

export const RDSMOOD_FORMAT = 'rdsmood'
export const RDSMOOD_VERSION = 1
type Row = Record<string, unknown>
interface Manifest { format: string; version: number; appVersion: string; exportedAt: string; projectName: string }
interface ProjectData { project: Row; spaces: Row[]; boards: Row[]; versions: Row[]; assets: Asset[] }

const all = (db: DB, sql: string, ...p: unknown[]): Row[] => db.prepare(sql).all(...p) as Row[]
const str = z.string().max(2000)
/** Archive asset rows are untrusted: check shape and types before any of it touches the DB or the file system. */
const AssetSchema = z.object({
  id: z.string().min(1).max(200), segment: z.enum(SEGMENTS), category: str, subcategory: str, style: str, name: str, code: str, supplier: str, color: str, finish: str, size: str,
  tags: z.array(str).max(200), price: z.number().nullable(), fileRel: str, thumbRel: str, previewRel: str, attrs: z.record(z.string(), str),
  sha256: z.string().max(128).nullable(), width: z.number(), height: z.number(), mime: z.string().max(100), isPlaceholder: z.boolean(), favorite: z.boolean(),
  hidden: z.boolean(), lastUsedAt: z.string().nullable(), createdAt: z.string(), updatedAt: z.string()
}) satisfies z.ZodType<Asset>
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg'])
const imgExt = (rel: string): string => { const e = path.extname(safeRel(rel)).toLowerCase(); if (!IMAGE_EXT.has(e)) throw new Error(`Unsupported file type in archive: ${rel}`); return e }
/** Insert archive rows, keeping only columns the table really has (archive keys are never trusted as SQL). */
function insertRows(db: DB, table: 'projects' | 'spaces' | 'boards' | 'board_versions', rows: Row[]): void {
  if (!rows.length) return
  const known = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name))
  const cols = Object.keys(rows[0]!).filter((c) => known.has(c))
  const st = db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((c) => `@${c}`).join(',')})`)
  for (const r of rows) st.run(Object.fromEntries(cols.map((c) => [c, r[c] ?? null])))
}
/** Replace asset ids inside a scene's image elements. */
export function remapScene(sceneJson: string, map: Map<string, string>): string {
  if (!map.size) return sceneJson
  try {
    const s = JSON.parse(sceneJson) as { elements?: { kind?: string; assetId?: string }[] }
    for (const e of s.elements ?? []) if (e.kind === 'image' && e.assetId && map.has(e.assetId)) e.assetId = map.get(e.assetId)
    return JSON.stringify(s)
  } catch { return sceneJson }
}

/** Assets a project needs, with their files. */
function projectAssets(db: DB, data: Omit<ProjectData, 'assets'>): Asset[] {
  const ids = new Set<string>()
  for (const r of [...data.boards, ...data.versions]) for (const id of assetIdsInScene(String(r.scene_json))) ids.add(id)
  if (data.project.cover_asset_id) ids.add(String(data.project.cover_asset_id))
  return getAssets(db, [...ids])
}
function assetFiles(paths: DataPaths, a: Asset): ZipEntryIn[] {
  return [
    { name: `files/library/${a.fileRel}`, file: path.join(paths.library, a.fileRel) },
    { name: `files/thumbs/${a.thumbRel}`, file: path.join(paths.thumbs, a.thumbRel) },
    ...(a.previewRel ? [{ name: `files/thumbs/${a.previewRel}`, file: path.join(paths.thumbs, a.previewRel) }] : [])
  ]
}

/** Write a project (spaces, boards, versions, every asset it uses) to a single .rdsmood zip. */
export async function exportProject(db: DB, paths: DataPaths, projectId: string, out: string, appVersion: string): Promise<{ boards: number; assets: number; missing: string[] }> {
  const project = all(db, 'SELECT * FROM projects WHERE id=?', projectId)[0]
  if (!project) throw new Error('Project not found')
  const spaces = all(db, 'SELECT * FROM spaces WHERE project_id=? AND deleted_at IS NULL', projectId)
  const boards = all(db, `SELECT * FROM boards WHERE deleted_at IS NULL AND space_id IN (SELECT id FROM spaces WHERE project_id=? AND deleted_at IS NULL)`, projectId)
  const versions = all(db, `SELECT * FROM board_versions WHERE board_id IN (${boards.map(() => '?').join(',') || "''"})`, ...boards.map((b) => b.id))
  const assets = projectAssets(db, { project, spaces, boards, versions })
  const manifest: Manifest = { format: RDSMOOD_FORMAT, version: RDSMOOD_VERSION, appVersion, exportedAt: nowIso(), projectName: String(project.name) }
  const data: ProjectData = { project, spaces, boards, versions, assets }
  const { missing } = await writeZip(out, [
    { name: 'manifest.json', data: JSON.stringify(manifest, null, 2) },
    { name: 'project.json', data: JSON.stringify(data) },
    ...assets.flatMap((a) => assetFiles(paths, a))
  ])
  return { boards: boards.length, assets: assets.length, missing }
}

/** Bring archived assets into the library: same id or same file hash → reuse, otherwise copy files under a fresh id. */
export async function mergeAssets(db: DB, paths: DataPaths, zip: Awaited<ReturnType<typeof openZip>>, incoming: Asset[]): Promise<{ map: Map<string, string>; added: number; reused: number; addedIds: string[] }> {
  const map = new Map<string, string>()
  const addedIds: string[] = []
  let reused = 0
  const dest = (base: string, rel: string): string => { const f = resolveInside(base, rel); if (!f) throw new Error(`Unsafe path in archive: ${rel}`); return f }
  for (const a of incoming) {
    const asset = AssetSchema.parse(a) // archive content is untrusted: shape + types
    const same = (SAFE_ID.test(asset.id) ? getAsset(db, asset.id) : null) ?? (asset.sha256 ? findBySha(db, asset.sha256) : null)
    if (same) { map.set(asset.id, same.id); reused++; continue }
    // keep the id when it is a normal id so brand kits / other PCs stay in sync; never let it shape a path otherwise
    const id = SAFE_ID.test(asset.id) ? asset.id : newId()
    const fileRel = `${asset.segment}/${id}${imgExt(asset.fileRel)}`
    const thumbRel = `${id}${imgExt(asset.thumbRel)}`
    const previewRel = asset.previewRel ? `${id}-p${imgExt(asset.previewRel)}` : ''
    const src = `files/library/${safeRel(asset.fileRel)}`
    if (!zip.has(src)) continue // broken archive entry → leave the reference missing (shown as "Missing image")
    await zip.extract(src, dest(paths.library, fileRel))
    const th = `files/thumbs/${safeRel(asset.thumbRel)}`
    if (zip.has(th)) await zip.extract(th, dest(paths.thumbs, thumbRel))
    if (previewRel) { const pv = `files/thumbs/${safeRel(asset.previewRel)}`; if (zip.has(pv)) await zip.extract(pv, dest(paths.thumbs, previewRel)) }
    insertAsset(db, { ...asset, id, fileRel, thumbRel, previewRel, favorite: false, lastUsedAt: null, updatedAt: nowIso() })
    map.set(asset.id, id); addedIds.push(id)
  }
  return { map, added: addedIds.length, reused, addedIds }
}


/** Import a .rdsmood. If the project already exists here, it comes in as a copy with new ids ("… (imported)"). */
export async function importProject(db: DB, paths: DataPaths, file: string): Promise<ImportProjectResult> {
  const zip = await openZip(file)
  try {
    if (!zip.has('manifest.json') || !zip.has('project.json')) throw new Error('This file is not an RDS project backup (.rdsmood).')
    const m = await zip.readJson<Manifest>('manifest.json')
    if (m.format !== RDSMOOD_FORMAT) throw new Error('This file is not an RDS project backup (.rdsmood).')
    if (m.version > RDSMOOD_VERSION) throw new Error('This backup was made by a newer version of RDS Moodboard Studio. Please update the app.')
    const d = await zip.readJson<ProjectData>('project.json')
    if (!d || typeof d !== 'object' || !d.project || !Array.isArray(d.spaces) || !Array.isArray(d.boards) || !Array.isArray(d.versions) || !Array.isArray(d.assets)) throw new Error('This project backup is damaged.')
    const { map, added, reused, addedIds } = await mergeAssets(db, paths, zip, d.assets)
    const exists = !!db.prepare('SELECT 1 FROM projects WHERE id=?').get(d.project.id)
    const ids = new Map<string, string>()
    const id = (old: unknown): string => { const k = String(old); if (!exists) return k; if (!ids.has(k)) ids.set(k, newId()); return ids.get(k)! }
    const now = nowIso()
    const project = { ...d.project, id: id(d.project.id), name: exists ? `${String(d.project.name)} (imported)` : d.project.name, deleted_at: null, archived: 0, updated_at: now,
      cover_asset_id: d.project.cover_asset_id ? map.get(String(d.project.cover_asset_id)) ?? d.project.cover_asset_id : null }
    try { db.transaction(() => {
      insertRows(db, 'projects', [project])
      insertRows(db, 'spaces', d.spaces.map((s) => ({ ...s, id: id(s.id), project_id: project.id })))
      insertRows(db, 'boards', d.boards.map((b) => ({ ...b, id: id(b.id), space_id: id(b.space_id), scene_json: remapScene(String(b.scene_json), map) })))
      insertRows(db, 'board_versions', d.versions.map((v) => ({ ...v, id: id(v.id), board_id: id(v.board_id), scene_json: remapScene(String(v.scene_json), map) })))
      const usage = db.prepare('INSERT OR IGNORE INTO asset_usage (asset_id, board_id) VALUES (?,?)')
      for (const b of d.boards) for (const a of assetIdsInScene(remapScene(String(b.scene_json), map))) usage.run(a, id(b.id))
    })() } catch (e) {
      for (const a of addedIds) deleteAsset(db, paths, a) // no orphan library items from a failed import
      throw e
    }
    logHistory(db, { entityType: 'project', entityId: String(project.id), label: String(project.name), action: 'imported' })
    return { projectId: String(project.id), name: String(project.name), boards: d.boards.length, assetsAdded: added, assetsReused: reused, renamed: exists }
  } finally { zip.close() }
}

export const isRdsFile = (p: string): 'rdsmood' | 'rdslib' | null => (/\.rdsmood$/i.test(p) ? 'rdsmood' : /\.rdslib$/i.test(p) ? 'rdslib' : null)
export const fileExists = (p: string): boolean => { try { return fs.statSync(p).isFile() } catch { return false } }
