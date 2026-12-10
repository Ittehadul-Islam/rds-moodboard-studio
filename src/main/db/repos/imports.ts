import type { DB } from '../connection'
import { nowIso } from '../util'
import { slug, setCustomSegments } from '@shared/taxonomy'
import type { CustomSegment, ImportBatch } from '@shared/library'

/** Import batches: every import (files, a folder, a paste) is one batch, so a mistaken import can be removed in one go. */
export function startBatch(db: DB, id: string, label: string): void {
  db.prepare('INSERT OR IGNORE INTO import_batches (id, label, created_at) VALUES (?,?,?)').run(id, label.slice(0, 200), nowIso())
}
export function tagBatch(db: DB, assetId: string, batchId: string): void {
  db.prepare('UPDATE assets SET import_batch=? WHERE id=?').run(batchId, assetId)
}
export function listBatches(db: DB, limit = 30): ImportBatch[] {
  return db.prepare(`SELECT b.id, b.label, b.created_at AS createdAt, COUNT(a.id) AS count FROM import_batches b
    JOIN assets a ON a.import_batch=b.id AND a.segment <> 'logo' GROUP BY b.id ORDER BY b.created_at DESC LIMIT ?`).all(limit) as ImportBatch[]
}
export const batchAssetIds = (db: DB, id: string): string[] => (db.prepare('SELECT id FROM assets WHERE import_batch=?').all(id) as { id: string }[]).map((r) => r.id)
/** Boards that use any of these assets. */
export function boardsUsing(db: DB, ids: string[]): number {
  if (!ids.length) return 0
  return (db.prepare(`SELECT COUNT(DISTINCT board_id) AS n FROM asset_usage WHERE asset_id IN (${ids.map(() => '?').join(',')})`).get(...ids) as { n: number }).n
}

// ---- custom segments ----
export function listCustomSegments(db: DB): CustomSegment[] {
  return db.prepare('SELECT key, name FROM custom_segments ORDER BY created_at, name').all() as CustomSegment[]
}
/** Keep the shared taxonomy (pickers, folder mapping, export folders) in step with the database. */
export const syncCustomSegments = (db: DB): void => setCustomSegments(listCustomSegments(db))
export function createCustomSegment(db: DB, name: string): CustomSegment {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 60)
  if (!clean) throw new Error('Give the segment a name')
  const existing = listCustomSegments(db).find((c) => c.name.toLowerCase() === clean.toLowerCase())
  if (existing) return existing
  const base = slug(clean) || 'segment'
  let key = base
  for (let i = 2; db.prepare('SELECT 1 FROM custom_segments WHERE key=?').get(key); i++) key = `${base}-${i}`
  db.prepare('INSERT INTO custom_segments (key, name, created_at) VALUES (?,?,?)').run(key, clean, nowIso())
  syncCustomSegments(db)
  return { key, name: clean }
}
export function renameCustomSegment(db: DB, key: string, name: string): void {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 60)
  if (!clean) throw new Error('Give the segment a name')
  db.prepare('UPDATE custom_segments SET name=? WHERE key=?').run(clean, key)
  syncCustomSegments(db)
}
/** Delete a custom segment; refused while it still holds library items (delete or move those first). */
export function deleteCustomSegment(db: DB, key: string): void {
  const n = (db.prepare("SELECT COUNT(*) AS n FROM assets WHERE segment='custom' AND category=?").get(key) as { n: number }).n
  if (n) throw new Error(`This segment still has ${n} item${n === 1 ? '' : 's'}. Delete or move them first.`)
  db.prepare('DELETE FROM custom_segments WHERE key=?').run(key)
  syncCustomSegments(db)
}
/** Merge segments from another PC (.rdslib); same key keeps the local name. */
export function mergeCustomSegments(db: DB, list: CustomSegment[]): number {
  let n = 0
  const st = db.prepare('INSERT OR IGNORE INTO custom_segments (key, name, created_at) VALUES (?,?,?)')
  for (const c of list) if (/^[a-z0-9-]{1,80}$/.test(c.key) && c.name.trim()) n += st.run(c.key, c.name.trim().slice(0, 60), nowIso()).changes
  syncCustomSegments(db)
  return n
}
