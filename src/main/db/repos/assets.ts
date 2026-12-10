import type { DB } from '../connection'
import type { Asset, AssetMetaPatch, AssetPage, AssetQuery } from '@shared/library'
import type { Segment } from '@shared/scene'
import { nowIso } from '../util'

interface AssetRow {
  id: string; segment: string; category: string; subcategory: string; style: string; name: string; code: string; supplier: string
  color: string; finish: string; size: string; tags_json: string; price: number | null; file_rel: string; thumb_rel: string; preview_rel: string
  attrs_json: string; sha256: string | null; width: number; height: number; mime: string; is_placeholder: number; favorite: number; hidden: number
  last_used_at: string | null; created_at: string; updated_at: string
}

const parse = <T>(s: string, fb: T): T => { try { return JSON.parse(s) as T } catch { return fb } }

export function rowToAsset(r: AssetRow): Asset {
  return {
    id: r.id, segment: r.segment as Segment, category: r.category, subcategory: r.subcategory, style: r.style, name: r.name, code: r.code,
    supplier: r.supplier, color: r.color, finish: r.finish, size: r.size, tags: parse<string[]>(r.tags_json, []), price: r.price,
    fileRel: r.file_rel, thumbRel: r.thumb_rel, previewRel: r.preview_rel, attrs: parse<Record<string, string>>(r.attrs_json, {}),
    sha256: r.sha256, width: r.width, height: r.height, mime: r.mime, isPlaceholder: r.is_placeholder === 1, favorite: r.favorite === 1,
    hidden: r.hidden === 1, lastUsedAt: r.last_used_at, createdAt: r.created_at, updatedAt: r.updated_at
  }
}

function toParams(a: Asset): Record<string, unknown> {
  return {
    id: a.id, segment: a.segment, category: a.category, subcategory: a.subcategory, style: a.style, name: a.name, code: a.code, supplier: a.supplier,
    color: a.color, finish: a.finish, size: a.size, tags_json: JSON.stringify(a.tags), price: a.price, file_rel: a.fileRel, thumb_rel: a.thumbRel,
    preview_rel: a.previewRel, attrs_json: JSON.stringify(a.attrs), sha256: a.sha256, width: a.width, height: a.height, mime: a.mime,
    is_placeholder: a.isPlaceholder ? 1 : 0, favorite: a.favorite ? 1 : 0, hidden: a.hidden ? 1 : 0, last_used_at: a.lastUsedAt,
    created_at: a.createdAt, updated_at: a.updatedAt
  }
}

function syncFts(db: DB, a: Asset): void {
  db.prepare('DELETE FROM assets_fts WHERE asset_id=?').run(a.id)
  db.prepare('INSERT INTO assets_fts (asset_id, name, code, supplier, tags, category, style) VALUES (?,?,?,?,?,?,?)')
    .run(a.id, a.name, a.code, a.supplier, [...a.tags, ...Object.values(a.attrs), a.finish, a.color].join(' '), `${a.segment} ${a.category} ${a.subcategory}`, a.style)
}

export function insertAsset(db: DB, a: Asset): Asset {
  db.transaction(() => {
    db.prepare(`INSERT INTO assets (id,segment,category,subcategory,style,name,code,supplier,color,finish,size,tags_json,price,file_rel,thumb_rel,preview_rel,attrs_json,
      sha256,width,height,mime,is_placeholder,favorite,hidden,last_used_at,created_at,updated_at) VALUES (@id,@segment,@category,@subcategory,@style,@name,@code,@supplier,
      @color,@finish,@size,@tags_json,@price,@file_rel,@thumb_rel,@preview_rel,@attrs_json,@sha256,@width,@height,@mime,@is_placeholder,@favorite,@hidden,@last_used_at,@created_at,@updated_at)`).run(toParams(a))
    syncFts(db, a)
  })()
  return a
}

export function getAsset(db: DB, id: string): Asset | null {
  const r = db.prepare('SELECT * FROM assets WHERE id=?').get(id) as AssetRow | undefined
  return r ? rowToAsset(r) : null
}
export function getAssets(db: DB, ids: string[]): Asset[] {
  if (!ids.length) return []
  const out: Asset[] = []
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500)
    out.push(...(db.prepare(`SELECT * FROM assets WHERE id IN (${chunk.map(() => '?').join(',')})`).all(...chunk) as AssetRow[]).map(rowToAsset))
  }
  return out
}
export function findBySha(db: DB, sha: string): Asset | null {
  const r = db.prepare('SELECT * FROM assets WHERE sha256=?').get(sha) as AssetRow | undefined
  return r ? rowToAsset(r) : null
}

/** FTS5 prefix query from free text; strips FTS syntax characters. */
export function ftsQuery(text: string): string | null {
  const toks = text.normalize('NFKC').split(/[\s"'*^():\-+]+/).map((t) => t.trim()).filter(Boolean).slice(0, 8)
  return toks.length ? toks.map((t) => `"${t.replace(/"/g, '')}"*`).join(' ') : null
}

export function listAssets(db: DB, q: AssetQuery = {}): AssetPage {
  const where: string[] = []
  const p: Record<string, unknown> = {}
  if (q.segment) { where.push('a.segment=@segment'); p.segment = q.segment }
  if (q.category) { where.push('a.category=@category'); p.category = q.category }
  if (q.subcategory) { where.push('a.subcategory=@subcategory'); p.subcategory = q.subcategory }
  if (q.style) { where.push('a.style=@style'); p.style = q.style }
  if (q.favoritesOnly) where.push('a.favorite=1')
  if (q.recentOnly) where.push('a.last_used_at IS NOT NULL')
  if (!q.includeHidden) where.push('a.hidden=0')
  if (q.hidePlaceholders) where.push('a.is_placeholder=0')
  Object.entries(q.attrs ?? {}).forEach(([k, v], i) => { if (v) { where.push(`json_extract(a.attrs_json, @ak${i}) = @av${i}`); p[`ak${i}`] = `$.${k}`; p[`av${i}`] = v } })
  const fts = q.search ? ftsQuery(q.search) : null
  if (fts) { where.push('a.id IN (SELECT asset_id FROM assets_fts WHERE assets_fts MATCH @fts)'); p.fts = fts }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const order = q.recentOnly ? 'a.last_used_at DESC' : 'a.favorite DESC, a.is_placeholder ASC, a.created_at DESC, a.name COLLATE NOCASE'
  const total = (db.prepare(`SELECT COUNT(*) n FROM assets a ${w}`).get(p) as { n: number }).n
  const items = (db.prepare(`SELECT a.* FROM assets a ${w} ORDER BY ${order} LIMIT @limit OFFSET @offset`)
    .all({ ...p, limit: q.limit ?? 200, offset: q.offset ?? 0 }) as AssetRow[]).map(rowToAsset)
  return { items, total }
}

export function updateAsset(db: DB, id: string, patch: AssetMetaPatch & { fileRel?: string; thumbRel?: string; previewRel?: string; sha256?: string | null; width?: number; height?: number; mime?: string }): Asset {
  const cur = getAsset(db, id)
  if (!cur) throw new Error(`Asset ${id} not found`)
  const next: Asset = { ...cur, ...patch, name: (patch.name ?? cur.name).trim() || cur.name, updatedAt: nowIso() }
  db.transaction(() => {
    db.prepare(`UPDATE assets SET segment=@segment, category=@category, subcategory=@subcategory, style=@style, name=@name, code=@code, supplier=@supplier,
      color=@color, finish=@finish, size=@size, tags_json=@tags_json, price=@price, file_rel=@file_rel, thumb_rel=@thumb_rel, preview_rel=@preview_rel,
      attrs_json=@attrs_json, sha256=@sha256, width=@width, height=@height, mime=@mime, favorite=@favorite, hidden=@hidden, updated_at=@updated_at WHERE id=@id`).run(toParams(next))
    syncFts(db, next)
  })()
  return next
}

export function markUsed(db: DB, ids: string[]): void {
  const now = nowIso()
  const st = db.prepare('UPDATE assets SET last_used_at=? WHERE id=?')
  db.transaction(() => { for (const id of ids) st.run(now, id) })()
}

export interface AssetUsage { boardId: string; boardName: string; projectName: string }
export function assetUsage(db: DB, id: string): AssetUsage[] {
  return db.prepare(`SELECT b.id AS boardId, b.name AS boardName, p.name AS projectName FROM asset_usage u
    JOIN boards b ON b.id=u.board_id JOIN spaces s ON s.id=b.space_id JOIN projects p ON p.id=s.project_id WHERE u.asset_id=? ORDER BY p.name, b.name`).all(id) as AssetUsage[]
}

export function deleteAssetRow(db: DB, id: string): Asset | null {
  const a = getAsset(db, id)
  if (!a) return null
  db.transaction(() => {
    db.prepare('DELETE FROM assets WHERE id=?').run(id)
    db.prepare('DELETE FROM assets_fts WHERE asset_id=?').run(id)
    db.prepare('DELETE FROM asset_usage WHERE asset_id=?').run(id)
  })()
  return a
}

export function countAssets(db: DB, placeholdersOnly = false): number {
  return (db.prepare(`SELECT COUNT(*) n FROM assets ${placeholdersOnly ? 'WHERE is_placeholder=1' : ''}`).get() as { n: number }).n
}

export function categoryCounts(db: DB, segment: Segment): Record<string, number> {
  const rows = db.prepare('SELECT category, COUNT(*) n FROM assets WHERE segment=? AND hidden=0 GROUP BY category').all(segment) as { category: string; n: number }[]
  return Object.fromEntries(rows.map((r) => [r.category, r.n]))
}
