import type { DB } from '../connection'
import type { Board, BoardInput, BoardMeta, BoardStatus, BoardVersion } from '@shared/types'
import { emptyScene, parseScene } from '@shared/scene'
import type { Orientation } from '@shared/units'
import { newId, nowIso } from '../util'
import { logHistory } from './history'
import { touchProject } from './spaces'

interface BoardRow { id: string; space_id: string; name: string; status: string; orientation: string; theme: string; scene_json: string; thumb: string | null; deleted_at: string | null; created_at: string; updated_at: string }

const toMeta = (r: Omit<BoardRow, 'scene_json'>): BoardMeta => ({
  id: r.id, spaceId: r.space_id, name: r.name, status: r.status as BoardStatus, orientation: r.orientation as Orientation,
  theme: r.theme, deletedAt: r.deleted_at, createdAt: r.created_at, updatedAt: r.updated_at, thumb: r.thumb
})

const projectIdOfSpace = (db: DB, spaceId: string): string | undefined =>
  (db.prepare('SELECT project_id FROM spaces WHERE id=?').get(spaceId) as { project_id: string } | undefined)?.project_id

/** Asset ids referenced by a scene — used to maintain asset_usage. */
export function assetIdsInScene(sceneJson: string): string[] {
  const { scene } = parseScene(sceneJson)
  return [...new Set(scene.elements.flatMap((e) => (e.kind === 'image' ? [e.assetId] : [])))]
}

function syncUsage(db: DB, boardId: string, sceneJson: string): void {
  db.prepare('DELETE FROM asset_usage WHERE board_id=?').run(boardId)
  const ins = db.prepare('INSERT OR IGNORE INTO asset_usage (asset_id, board_id) VALUES (?,?)')
  for (const a of assetIdsInScene(sceneJson)) ins.run(a, boardId)
}

export function createBoard(db: DB, input: BoardInput): Board {
  const now = nowIso()
  const orientation = input.orientation ?? 'portrait'
  const b: Board = {
    id: newId(), spaceId: input.spaceId, name: input.name.trim() || 'Moodboard', status: 'Draft', orientation,
    theme: input.theme ?? '', sceneJson: input.sceneJson ?? JSON.stringify(emptyScene(orientation)),
    deletedAt: null, createdAt: now, updatedAt: now, thumb: null
  }
  db.transaction(() => {
    db.prepare(`INSERT INTO boards (id,space_id,name,status,orientation,theme,scene_json,thumb,deleted_at,created_at,updated_at)
      VALUES (@id,@spaceId,@name,@status,@orientation,@theme,@sceneJson,NULL,NULL,@createdAt,@updatedAt)`).run(b)
    syncUsage(db, b.id, b.sceneJson)
  })()
  const pid = projectIdOfSpace(db, b.spaceId)
  if (pid) touchProject(db, pid)
  logHistory(db, { entityType: 'board', entityId: b.id, label: b.name, action: 'created' })
  return b
}

export function getBoard(db: DB, id: string): Board | null {
  const r = db.prepare('SELECT * FROM boards WHERE id=?').get(id) as BoardRow | undefined
  return r ? { ...toMeta(r), sceneJson: r.scene_json } : null
}

export function listBoards(db: DB, spaceId: string): BoardMeta[] {
  return (db.prepare(`SELECT id,space_id,name,status,orientation,theme,thumb,deleted_at,created_at,updated_at FROM boards
    WHERE space_id=? AND deleted_at IS NULL ORDER BY created_at`).all(spaceId) as BoardRow[]).map(toMeta)
}

export function listProjectBoards(db: DB, projectId: string): BoardMeta[] {
  return (db.prepare(`SELECT b.id,b.space_id,b.name,b.status,b.orientation,b.theme,b.thumb,b.deleted_at,b.created_at,b.updated_at
    FROM boards b JOIN spaces s ON s.id=b.space_id WHERE s.project_id=? AND b.deleted_at IS NULL AND s.deleted_at IS NULL
    ORDER BY s.sort, s.created_at, b.created_at`).all(projectId) as BoardRow[]).map(toMeta)
}

export interface SaveBoardInput { sceneJson?: string; thumb?: string | null; name?: string; status?: BoardStatus; orientation?: Orientation; theme?: string }

export function saveBoard(db: DB, id: string, patch: SaveBoardInput): BoardMeta {
  const cur = getBoard(db, id)
  if (!cur) throw new Error(`Board ${id} not found`)
  const next: Board = {
    ...cur,
    sceneJson: patch.sceneJson ?? cur.sceneJson,
    thumb: patch.thumb === undefined ? cur.thumb : patch.thumb,
    name: patch.name?.trim() || cur.name,
    status: patch.status ?? cur.status,
    orientation: patch.orientation ?? cur.orientation,
    theme: patch.theme ?? cur.theme,
    updatedAt: nowIso()
  }
  db.transaction(() => {
    db.prepare(`UPDATE boards SET scene_json=@sceneJson, thumb=@thumb, name=@name, status=@status, orientation=@orientation,
      theme=@theme, updated_at=@updatedAt WHERE id=@id`).run(next)
    if (patch.sceneJson !== undefined) syncUsage(db, id, next.sceneJson)
  })()
  if (patch.status && patch.status !== cur.status) {
    createVersion(db, id, `Status → ${patch.status}`)
    logHistory(db, { entityType: 'board', entityId: id, label: next.name, action: `marked ${patch.status}` })
  }
  const pid = projectIdOfSpace(db, next.spaceId)
  if (pid) touchProject(db, pid)
  const { sceneJson: _s, ...meta } = next
  return meta
}

export function duplicateBoard(db: DB, id: string, asNewVersion = true): Board {
  const src = getBoard(db, id)
  if (!src) throw new Error(`Board ${id} not found`)
  const n = (db.prepare('SELECT COUNT(*) AS n FROM boards WHERE space_id=?').get(src.spaceId) as { n: number }).n
  const b = createBoard(db, {
    spaceId: src.spaceId, name: asNewVersion ? `${src.name.replace(/ v\d+$/, '')} v${n + 1}` : `${src.name} (copy)`,
    orientation: src.orientation, theme: src.theme, sceneJson: src.sceneJson
  })
  db.prepare('UPDATE boards SET thumb=? WHERE id=?').run(src.thumb, b.id)
  return { ...b, thumb: src.thumb }
}

// ---- version history ----
const MAX_VERSIONS = 100

export function createVersion(db: DB, boardId: string, label: string, opts: { skipIfSame?: boolean } = {}): BoardVersion {
  const b = getBoard(db, boardId)
  if (!b) throw new Error(`Board ${boardId} not found`)
  if (opts.skipIfSame) { // e.g. "Before repair": don't push good versions out by re-saving the same content on every open
    const last = db.prepare('SELECT id, label, scene_json, thumb, created_at FROM board_versions WHERE board_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(boardId) as { id: string; label: string; scene_json: string; thumb: string | null; created_at: string } | undefined
    if (last && last.scene_json === b.sceneJson) return { id: last.id, boardId, label: last.label, thumb: last.thumb, createdAt: last.created_at }
  }
  const v = { id: newId(), boardId, label: label.trim() || 'Saved version', sceneJson: b.sceneJson, thumb: b.thumb, createdAt: nowIso() }
  db.prepare('INSERT INTO board_versions (id,board_id,label,scene_json,thumb,created_at) VALUES (@id,@boardId,@label,@sceneJson,@thumb,@createdAt)').run(v)
  db.prepare(`DELETE FROM board_versions WHERE board_id=? AND id NOT IN
    (SELECT id FROM board_versions WHERE board_id=? ORDER BY created_at DESC, rowid DESC LIMIT ?)`).run(boardId, boardId, MAX_VERSIONS)
  return { id: v.id, boardId, label: v.label, thumb: v.thumb, createdAt: v.createdAt }
}

export function listVersions(db: DB, boardId: string): BoardVersion[] {
  return db.prepare(`SELECT id, board_id AS boardId, label, thumb, created_at AS createdAt FROM board_versions
    WHERE board_id=? ORDER BY created_at DESC, rowid DESC`).all(boardId) as BoardVersion[]
}

/** Restore: snapshot current state first (so restore is itself undoable), then copy version scene in. */
export function restoreVersion(db: DB, versionId: string): Board {
  const v = db.prepare('SELECT * FROM board_versions WHERE id=?').get(versionId) as { board_id: string; label: string; scene_json: string; thumb: string | null } | undefined
  if (!v) throw new Error(`Version ${versionId} not found`)
  return db.transaction(() => {
    createVersion(db, v.board_id, 'Before restore')
    saveBoard(db, v.board_id, { sceneJson: v.scene_json, thumb: v.thumb })
    const b = getBoard(db, v.board_id)!
    logHistory(db, { entityType: 'board', entityId: b.id, label: b.name, action: `restored "${v.label}"` })
    return b
  })()
}
