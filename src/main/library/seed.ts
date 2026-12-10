import { createHash } from 'node:crypto'
import type { DB } from '../db/connection'
import type { DataPaths } from '../storage/dataFolder'
import { buildPlaceholderCatalog } from '@shared/placeholders'
import { getAsset, insertAsset } from '../db/repos/assets'
import { placeholderAsset } from './store'

export const placeholderId = (key: string): string => `ph_${createHash('sha1').update(key).digest('hex').slice(0, 14)}`

/** Insert any built-in placeholder that is not yet in the library (idempotent; deleted placeholders stay deleted). */
export function seedPlaceholders(db: DB, paths: DataPaths): number {
  const done = new Set((db.prepare(`SELECT value_json FROM settings WHERE key='seeded_placeholders'`).get() as { value_json: string } | undefined)?.value_json
    ? (JSON.parse((db.prepare(`SELECT value_json FROM settings WHERE key='seeded_placeholders'`).get() as { value_json: string }).value_json) as string[]) : [])
  let n = 0
  const catalog = buildPlaceholderCatalog()
  db.transaction(() => {
    for (const d of catalog) {
      const id = placeholderId(d.key)
      if (done.has(id) || getAsset(db, id)) { done.add(id); continue }
      insertAsset(db, placeholderAsset(id, { segment: d.segment, category: d.category, subcategory: d.subcategory, style: d.style, name: d.name }, d.render(), paths, d.attrs))
      done.add(id); n++
    }
    db.prepare(`INSERT INTO settings (key, value_json) VALUES ('seeded_placeholders', ?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json`).run(JSON.stringify([...done]))
  })()
  return n
}
