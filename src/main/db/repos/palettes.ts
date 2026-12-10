import type { DB } from '../connection'
import type { Palette } from '@shared/palette'
import { newId, nowIso } from '../util'

interface Row { id: string; name: string; colors_json: string; theme: string; is_preset: number; created_at: string }
const toP = (r: Row): Palette => ({ id: r.id, name: r.name, colors: JSON.parse(r.colors_json) as string[], theme: r.theme, isPreset: r.is_preset === 1, createdAt: r.created_at })

export function listPalettes(db: DB): Palette[] {
  return (db.prepare('SELECT * FROM palettes ORDER BY is_preset ASC, created_at DESC').all() as Row[]).map(toP)
}
export function savePalette(db: DB, p: { id?: string; name: string; colors: string[]; theme?: string }): Palette {
  const colors = p.colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8)
  if (colors.length < 1) throw new Error('A palette needs at least one colour')
  const row = { id: p.id ?? newId(), name: p.name.trim() || 'My palette', colors_json: JSON.stringify(colors), theme: p.theme ?? '', is_preset: 0, created_at: nowIso() }
  db.prepare(`INSERT INTO palettes (id,name,colors_json,theme,is_preset,created_at) VALUES (@id,@name,@colors_json,@theme,@is_preset,@created_at)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, colors_json=excluded.colors_json, theme=excluded.theme`).run(row)
  return toP(row)
}
export function deletePalette(db: DB, id: string): void { db.prepare('DELETE FROM palettes WHERE id=? AND is_preset=0').run(id) }
