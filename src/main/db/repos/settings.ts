import type { DB } from '../connection'

export function getSetting<T>(db: DB, key: string, fallback: T): T {
  const r = db.prepare('SELECT value_json FROM settings WHERE key=?').get(key) as { value_json: string } | undefined
  if (!r) return fallback
  try { return JSON.parse(r.value_json) as T } catch { return fallback }
}
export function setSetting(db: DB, key: string, value: unknown): void {
  db.prepare('INSERT INTO settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json').run(key, JSON.stringify(value))
}
