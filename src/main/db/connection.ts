import Database from 'better-sqlite3'
import { MIGRATIONS, type Migration } from './migrations'

export type DB = Database.Database

export interface OpenOptions { readonly?: boolean; migrations?: Migration[] }

/** Open (or create) the database and bring the schema up to date. */
export function openDatabase(file: string, opts: OpenOptions = {}): DB {
  const db = new Database(file, { readonly: opts.readonly ?? false, fileMustExist: opts.readonly ?? false })
  // DELETE journal (not WAL) so the DB stays a single file — safer on SMB shared drives.
  if (!opts.readonly) db.pragma('journal_mode = DELETE')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')
  if (!opts.readonly) migrate(db, opts.migrations ?? MIGRATIONS)
  return db
}

export function schemaVersion(db: DB): number {
  return db.pragma('user_version', { simple: true }) as number
}

export function migrate(db: DB, migrations: Migration[] = MIGRATIONS): number[] {
  const applied: number[] = []
  const current = schemaVersion(db)
  const pending = [...migrations].sort((a, b) => a.version - b.version).filter((m) => m.version > current)
  for (const m of pending) {
    db.transaction(() => {
      db.exec(m.sql)
      db.pragma(`user_version = ${m.version}`)
    })()
    applied.push(m.version)
  }
  return applied
}
