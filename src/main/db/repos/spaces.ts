import type { DB } from '../connection'
import type { RoomType, Space, SpaceInput } from '@shared/types'
import { newId, nowIso } from '../util'
import { logHistory } from './history'

interface SpaceRow { id: string; project_id: string; name: string; room_type: string; custom_type: string; sort: number; deleted_at: string | null; created_at: string; updated_at: string }

const toSpace = (r: SpaceRow): Space => ({
  id: r.id, projectId: r.project_id, name: r.name, roomType: r.room_type as RoomType, customType: r.custom_type,
  sort: r.sort, deletedAt: r.deleted_at, createdAt: r.created_at, updatedAt: r.updated_at
})

export function createSpace(db: DB, input: SpaceInput): Space {
  const name = input.name.trim() || input.roomType
  const now = nowIso()
  const sort = (db.prepare('SELECT COALESCE(MAX(sort), -1) + 1 AS n FROM spaces WHERE project_id=?').get(input.projectId) as { n: number }).n
  const s: Space = { id: newId(), projectId: input.projectId, name, roomType: input.roomType, customType: input.customType ?? '', sort, deletedAt: null, createdAt: now, updatedAt: now }
  db.prepare(`INSERT INTO spaces (id,project_id,name,room_type,custom_type,sort,deleted_at,created_at,updated_at)
    VALUES (@id,@projectId,@name,@roomType,@customType,@sort,NULL,@createdAt,@updatedAt)`).run(s)
  touchProject(db, input.projectId)
  logHistory(db, { entityType: 'space', entityId: s.id, label: s.name, action: 'created' })
  return s
}

export function getSpace(db: DB, id: string): Space | null {
  const r = db.prepare('SELECT * FROM spaces WHERE id=?').get(id) as SpaceRow | undefined
  return r ? toSpace(r) : null
}

export function listSpaces(db: DB, projectId: string): Space[] {
  return (db.prepare('SELECT * FROM spaces WHERE project_id=? AND deleted_at IS NULL ORDER BY sort, created_at').all(projectId) as SpaceRow[]).map(toSpace)
}

export function updateSpace(db: DB, id: string, patch: Partial<Pick<Space, 'name' | 'roomType' | 'customType' | 'sort'>>): Space {
  const cur = getSpace(db, id)
  if (!cur) throw new Error(`Space ${id} not found`)
  const next = { ...cur, ...patch, updatedAt: nowIso() }
  db.prepare('UPDATE spaces SET name=@name, room_type=@roomType, custom_type=@customType, sort=@sort, updated_at=@updatedAt WHERE id=@id').run(next)
  touchProject(db, cur.projectId)
  return next
}

export function touchProject(db: DB, projectId: string): void {
  db.prepare('UPDATE projects SET updated_at=? WHERE id=?').run(nowIso(), projectId)
}
