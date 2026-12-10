import type { DB } from '../connection'
import type { HistoryEntry } from '@shared/types'
import { newId, nowIso } from '../util'

const MAX_HISTORY = 500

export function logHistory(db: DB, e: Omit<HistoryEntry, 'id' | 'at'>): void {
  db.prepare('INSERT INTO recent_history (id, entity_type, entity_id, label, action, at) VALUES (?,?,?,?,?,?)')
    .run(newId(), e.entityType, e.entityId, e.label, e.action, nowIso())
  db.prepare('DELETE FROM recent_history WHERE id NOT IN (SELECT id FROM recent_history ORDER BY at DESC, rowid DESC LIMIT ?)').run(MAX_HISTORY)
}

export function listHistory(db: DB, limit = 30): HistoryEntry[] {
  return db.prepare(`SELECT id, entity_type AS entityType, entity_id AS entityId, label, action, at
    FROM recent_history ORDER BY at DESC, rowid DESC LIMIT ?`).all(limit) as HistoryEntry[]
}
