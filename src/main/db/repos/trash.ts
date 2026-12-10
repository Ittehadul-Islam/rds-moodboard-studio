import type { DB } from '../connection'
import type { TrashItem } from '@shared/types'
import { addDays, nowIso, TRASH_DAYS } from '../util'
import { logHistory } from './history'

type Kind = TrashItem['entityType']
const TABLE: Record<Kind, string> = { project: 'projects', space: 'spaces', board: 'boards' }

export function moveToTrash(db: DB, kind: Kind, id: string): void {
  const row = db.prepare(`SELECT name FROM ${TABLE[kind]} WHERE id=?`).get(id) as { name: string } | undefined
  if (!row) throw new Error(`${kind} ${id} not found`)
  db.prepare(`UPDATE ${TABLE[kind]} SET deleted_at=? WHERE id=?`).run(nowIso(), id)
  logHistory(db, { entityType: kind, entityId: id, label: row.name, action: 'moved to trash' })
}

/** Restore an item. Trashed parents (space, project) come back too, so a restored board is never hidden or purged with its parent. */
export function restoreFromTrash(db: DB, kind: Kind, id: string): void {
  db.transaction(() => {
    db.prepare(`UPDATE ${TABLE[kind]} SET deleted_at=NULL WHERE id=?`).run(id)
    let spaceId = kind === 'space' ? id : null
    if (kind === 'board') spaceId = (db.prepare('SELECT space_id FROM boards WHERE id=?').get(id) as { space_id: string } | undefined)?.space_id ?? null
    if (spaceId) db.prepare('UPDATE spaces SET deleted_at=NULL WHERE id=?').run(spaceId)
    const projectId = spaceId ? (db.prepare('SELECT project_id FROM spaces WHERE id=?').get(spaceId) as { project_id: string } | undefined)?.project_id : null
    if (projectId) db.prepare('UPDATE projects SET deleted_at=NULL WHERE id=?').run(projectId)
  })()
  const row = db.prepare(`SELECT name FROM ${TABLE[kind]} WHERE id=?`).get(id) as { name: string } | undefined
  if (row) logHistory(db, { entityType: kind, entityId: id, label: row.name, action: 'restored' })
}

export function listTrash(db: DB): TrashItem[] {
  const rows = db.prepare(`
    SELECT 'project' AS entityType, id, name, deleted_at AS deletedAt FROM projects WHERE deleted_at IS NOT NULL
    UNION ALL SELECT 'space', id, name, deleted_at FROM spaces WHERE deleted_at IS NOT NULL
    UNION ALL SELECT 'board', id, name, deleted_at FROM boards WHERE deleted_at IS NOT NULL
    ORDER BY deletedAt DESC`).all() as Omit<TrashItem, 'purgeAt'>[]
  return rows.map((r) => ({ ...r, purgeAt: addDays(r.deletedAt, TRASH_DAYS) }))
}

export function deleteForever(db: DB, kind: Kind, id: string): void {
  db.prepare(`DELETE FROM ${TABLE[kind]} WHERE id=?`).run(id) // FK cascades remove children + versions + usage
}

/** Remove anything trashed more than TRASH_DAYS ago. Returns number of rows purged. */
export function purgeTrash(db: DB, now = new Date()): number {
  const cutoff = new Date(now.getTime() - TRASH_DAYS * 86_400_000).toISOString()
  let n = 0
  db.transaction(() => {
    for (const t of ['boards', 'spaces', 'projects']) n += db.prepare(`DELETE FROM ${t} WHERE deleted_at IS NOT NULL AND deleted_at < ?`).run(cutoff).changes
  })()
  return n
}
