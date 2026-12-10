import type { DB } from '../connection'
import type { BoardStatus, Project, ProjectFilter, ProjectInput, ProjectSummary } from '@shared/types'
import { newId, nowIso } from '../util'
import { logHistory } from './history'

interface ProjectRow {
  id: string; name: string; client: string; location: string; code: string; date: string; cover_asset_id: string | null
  style: string; archived: number; deleted_at: string | null; created_at: string; updated_at: string
}

export function rowToProject(r: ProjectRow): Project {
  return {
    id: r.id, name: r.name, client: r.client, location: r.location, code: r.code, date: r.date,
    coverAssetId: r.cover_asset_id, style: r.style, archived: r.archived === 1, deletedAt: r.deleted_at,
    createdAt: r.created_at, updatedAt: r.updated_at
  }
}

const STATUS_RANK: Record<BoardStatus, number> = { Draft: 1, Presented: 2, Approved: 3 }
const RANK_STATUS: BoardStatus[] = ['Draft', 'Draft', 'Presented', 'Approved']

export function createProject(db: DB, input: ProjectInput): Project {
  const name = input.name.trim()
  if (!name) throw new Error('Project name is required')
  const now = nowIso()
  const p: Project = {
    id: newId(), name, client: input.client ?? '', location: input.location ?? '', code: input.code ?? '',
    date: input.date ?? now.slice(0, 10), coverAssetId: input.coverAssetId ?? null, style: input.style ?? '',
    archived: false, deletedAt: null, createdAt: now, updatedAt: now
  }
  db.prepare(`INSERT INTO projects (id,name,client,location,code,date,cover_asset_id,style,archived,deleted_at,created_at,updated_at)
    VALUES (@id,@name,@client,@location,@code,@date,@coverAssetId,@style,0,NULL,@createdAt,@updatedAt)`).run(p)
  logHistory(db, { entityType: 'project', entityId: p.id, label: p.name, action: 'created' })
  return p
}

export function getProject(db: DB, id: string): Project | null {
  const r = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as ProjectRow | undefined
  return r ? rowToProject(r) : null
}

export function updateProject(db: DB, id: string, patch: Partial<ProjectInput>): Project {
  const cur = getProject(db, id)
  if (!cur) throw new Error(`Project ${id} not found`)
  const next = { ...cur, ...patch, updatedAt: nowIso() }
  if (!next.name.trim()) throw new Error('Project name is required')
  db.prepare(`UPDATE projects SET name=@name, client=@client, location=@location, code=@code, date=@date,
    cover_asset_id=@coverAssetId, style=@style, updated_at=@updatedAt WHERE id=@id`).run(next)
  logHistory(db, { entityType: 'project', entityId: id, label: next.name, action: 'edited' })
  return next
}

export function setProjectArchived(db: DB, id: string, archived: boolean): void {
  db.prepare('UPDATE projects SET archived=?, updated_at=? WHERE id=?').run(archived ? 1 : 0, nowIso(), id)
  const p = getProject(db, id)
  if (p) logHistory(db, { entityType: 'project', entityId: id, label: p.name, action: archived ? 'archived' : 'unarchived' })
}

export function listProjects(db: DB, f: ProjectFilter = {}): ProjectSummary[] {
  const where: string[] = ['p.deleted_at IS NULL']
  const params: Record<string, unknown> = {}
  if (!f.includeArchived) where.push('p.archived = 0')
  if (f.search?.trim()) {
    where.push(`(p.name LIKE @q OR p.client LIKE @q OR p.code LIKE @q OR p.location LIKE @q OR p.style LIKE @q)`)
    params.q = `%${f.search.trim()}%`
  }
  if (f.client) { where.push('p.client = @client'); params.client = f.client }
  if (f.style) { where.push('p.style = @style'); params.style = f.style }
  if (f.dateFrom) { where.push('p.date >= @dateFrom'); params.dateFrom = f.dateFrom }
  if (f.dateTo) { where.push('p.date <= @dateTo'); params.dateTo = f.dateTo }

  const rows = db.prepare(`
    SELECT p.*,
      (SELECT COUNT(*) FROM spaces s WHERE s.project_id = p.id AND s.deleted_at IS NULL) AS space_count,
      (SELECT COUNT(*) FROM boards b JOIN spaces s ON s.id = b.space_id
         WHERE s.project_id = p.id AND b.deleted_at IS NULL AND s.deleted_at IS NULL) AS board_count,
      (SELECT MAX(CASE b.status WHEN 'Approved' THEN 3 WHEN 'Presented' THEN 2 ELSE 1 END) FROM boards b JOIN spaces s ON s.id = b.space_id
         WHERE s.project_id = p.id AND b.deleted_at IS NULL AND s.deleted_at IS NULL) AS top_rank,
      (SELECT b.thumb FROM boards b JOIN spaces s ON s.id = b.space_id
         WHERE s.project_id = p.id AND b.deleted_at IS NULL AND s.deleted_at IS NULL AND b.thumb IS NOT NULL
         ORDER BY b.updated_at DESC LIMIT 1) AS cover_thumb
    FROM projects p WHERE ${where.join(' AND ')} ORDER BY p.updated_at DESC`).all(params) as (ProjectRow & {
      space_count: number; board_count: number; top_rank: number | null; cover_thumb: string | null })[]

  const out = rows.map((r) => ({
    ...rowToProject(r), spaceCount: r.space_count, boardCount: r.board_count,
    topStatus: r.top_rank ? RANK_STATUS[r.top_rank] ?? null : null, coverThumb: r.cover_thumb
  }))
  return f.status ? out.filter((p) => p.topStatus && STATUS_RANK[p.topStatus] === STATUS_RANK[f.status!]) : out
}

export function listClients(db: DB): string[] {
  return (db.prepare(`SELECT DISTINCT client FROM projects WHERE deleted_at IS NULL AND client <> '' ORDER BY client`).all() as { client: string }[]).map((r) => r.client)
}

/** Deep copy: project + spaces + boards (current scene only, no versions). */
export function duplicateProject(db: DB, id: string): Project {
  const src = getProject(db, id)
  if (!src) throw new Error(`Project ${id} not found`)
  return db.transaction(() => {
    const now = nowIso()
    const copy: Project = { ...src, id: newId(), name: `${src.name} (copy)`, archived: false, deletedAt: null, createdAt: now, updatedAt: now }
    db.prepare(`INSERT INTO projects (id,name,client,location,code,date,cover_asset_id,style,archived,deleted_at,created_at,updated_at)
      VALUES (@id,@name,@client,@location,@code,@date,@coverAssetId,@style,0,NULL,@createdAt,@updatedAt)`).run(copy)
    const spaces = db.prepare('SELECT id FROM spaces WHERE project_id=? AND deleted_at IS NULL').all(id) as { id: string }[]
    for (const s of spaces) {
      const sid = newId()
      db.prepare(`INSERT INTO spaces (id,project_id,name,room_type,custom_type,sort,deleted_at,created_at,updated_at)
        SELECT ?, ?, name, room_type, custom_type, sort, NULL, ?, ? FROM spaces WHERE id=?`).run(sid, copy.id, now, now, s.id)
      const boards = db.prepare('SELECT id FROM boards WHERE space_id=? AND deleted_at IS NULL').all(s.id) as { id: string }[]
      for (const b of boards) {
        const bid = newId()
        db.prepare(`INSERT INTO boards (id,space_id,name,status,orientation,theme,scene_json,thumb,deleted_at,created_at,updated_at)
          SELECT ?, ?, name, 'Draft', orientation, theme, scene_json, thumb, NULL, ?, ? FROM boards WHERE id=?`).run(bid, sid, now, now, b.id)
        db.prepare('INSERT OR IGNORE INTO asset_usage (asset_id, board_id) SELECT asset_id, ? FROM asset_usage WHERE board_id=?').run(bid, b.id)
      }
    }
    logHistory(db, { entityType: 'project', entityId: copy.id, label: copy.name, action: 'duplicated' })
    return copy
  })()
}
