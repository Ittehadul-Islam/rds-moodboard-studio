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

export const RDSMOOD_FORMAT = 'rdsmood'
export const RDSMOOD_VERSION = 1
type Row = Record<string, unknown>
interface Manifest { format: string; version: number; appVersion: string; exportedAt: string; projectName: string }
interface ProjectData { project: Row; spaces: Row[]; boards: Row[]; versions: Row[]; assets: Asset[] }

const all = (db: DB, sql: string, ...p: unknown[]): Row[] => db.prepare(sql).all(...p) as Row[]
function insertRows(db: DB, table: string, rows: Row[]): void {
  if (!rows.length) return
  const cols = Object.keys(rows[0]!)
  const st = db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((c) => `@${c}`).join(',')})`)
  for (const r of rows) st.run(r)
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
export async function mergeAssets(db: DB, paths: DataPaths, zip: Awaited<ReturnType<typeof openZip>>, incoming: Asset[]): Promise<{ map: Map<string, string>; added: number; reused: number }> {
  const map = new Map<string, string>()
  let added = 0, reused = 0
  for (const a of incoming) {
    const same = getAsset(db, a.id) ?? (a.sha256 ? findBySha(db, a.sha256) : null)
    if (same) { map.set(a.id, same.id); reused++; continue }
    const id = a.id // not present here (checked above) → keep the id so brand kits / other PCs stay in sync
    const ext = path.extname(safeRel(a.fileRel)) || '.bin'
    const fileRel = `${safeRel(a.segment)}/${id}${ext}`
    const thumbRel = `${id}${path.extname(safeRel(a.thumbRel))}`
    const previewRel = a.previewRel ? `${id}-p${path.extname(safeRel(a.previewRel))}` : ''
    const src = `files/library/${safeRel(a.fileRel)}`
    if (!zip.has(src)) continue // broken archive entry → leave the reference missing (shown as "Missing image")
    await zip.extract(src, path.join(paths.library, fileRel))
    if (zip.has(`files/thumbs/${a.thumbRel}`)) await zip.extract(`files/thumbs/${safeRel(a.thumbRel)}`, path.join(paths.thumbs, thumbRel))
    if (previewRel && zip.has(`files/thumbs/${a.previewRel}`)) await zip.extract(`files/thumbs/${safeRel(a.previewRel)}`, path.join(paths.thumbs, previewRel))
    insertAsset(db, { ...a, id, fileRel, thumbRel, previewRel, favorite: false, lastUsedAt: null, updatedAt: nowIso() })
    map.set(a.id, id); added++
  }
  return { map, added, reused }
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
    const { map, added, reused } = await mergeAssets(db, paths, zip, d.assets)
    const exists = !!db.prepare('SELECT 1 FROM projects WHERE id=?').get(d.project.id)
    const ids = new Map<string, string>()
    const id = (old: unknown): string => { const k = String(old); if (!exists) return k; if (!ids.has(k)) ids.set(k, newId()); return ids.get(k)! }
    const now = nowIso()
    const project = { ...d.project, id: id(d.project.id), name: exists ? `${String(d.project.name)} (imported)` : d.project.name, deleted_at: null, archived: 0, updated_at: now,
      cover_asset_id: d.project.cover_asset_id ? map.get(String(d.project.cover_asset_id)) ?? d.project.cover_asset_id : null }
    db.transaction(() => {
      insertRows(db, 'projects', [project])
      insertRows(db, 'spaces', d.spaces.map((s) => ({ ...s, id: id(s.id), project_id: project.id })))
      insertRows(db, 'boards', d.boards.map((b) => ({ ...b, id: id(b.id), space_id: id(b.space_id), scene_json: remapScene(String(b.scene_json), map) })))
      insertRows(db, 'board_versions', d.versions.map((v) => ({ ...v, id: id(v.id), board_id: id(v.board_id), scene_json: remapScene(String(v.scene_json), map) })))
      const usage = db.prepare('INSERT OR IGNORE INTO asset_usage (asset_id, board_id) VALUES (?,?)')
      for (const b of d.boards) for (const a of assetIdsInScene(remapScene(String(b.scene_json), map))) usage.run(a, id(b.id))
    })()
    logHistory(db, { entityType: 'project', entityId: String(project.id), label: String(project.name), action: 'imported' })
    return { projectId: String(project.id), name: String(project.name), boards: d.boards.length, assetsAdded: added, assetsReused: reused, renamed: exists }
  } finally { zip.close() }
}

export const isRdsFile = (p: string): 'rdsmood' | 'rdslib' | null => (/\.rdsmood$/i.test(p) ? 'rdsmood' : /\.rdslib$/i.test(p) ? 'rdslib' : null)
export const fileExists = (p: string): boolean => { try { return fs.statSync(p).isFile() } catch { return false } }
