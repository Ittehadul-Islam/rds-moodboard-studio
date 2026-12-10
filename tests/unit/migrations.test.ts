import { describe, expect, it } from 'vitest'
import path from 'node:path'
import Database from 'better-sqlite3'
import { migrate, openDatabase, schemaVersion } from '@main/db/connection'
import { LATEST_SCHEMA_VERSION, MIGRATIONS, type Migration } from '@main/db/migrations'
import { tmpDir } from '../helpers/db'

describe('migrations', () => {
  it('brings a fresh DB to the latest version', () => {
    const db = openDatabase(':memory:')
    expect(schemaVersion(db)).toBe(LATEST_SCHEMA_VERSION)
    const tables = (db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as { name: string }[]).map((r) => r.name)
    for (const t of ['projects', 'spaces', 'boards', 'board_versions', 'assets', 'asset_usage', 'palettes', 'brand_kit', 'recent_history', 'settings', 'import_batches', 'custom_segments']) expect(tables).toContain(t)
  })

  it('is idempotent on reopen and preserves data', () => {
    const file = path.join(tmpDir(), 'x.sqlite')
    const a = openDatabase(file)
    a.prepare(`INSERT INTO settings (key,value_json) VALUES ('k','1')`).run()
    a.close()
    const b = openDatabase(file)
    expect(migrate(b)).toEqual([])
    expect(b.prepare(`SELECT value_json FROM settings WHERE key='k'`).get()).toEqual({ value_json: '1' })
  })

  it('applies only pending migrations, in order, from an older schema', () => {
    const db = new Database(':memory:')
    migrate(db, MIGRATIONS.slice(0, 1))
    const extra: Migration[] = [...MIGRATIONS,
      { version: 99, name: 'add-col', sql: `ALTER TABLE projects ADD COLUMN budget REAL` },
      { version: 98, name: 'add-tbl', sql: `CREATE TABLE t98 (id INTEGER)` }]
    expect(migrate(db, extra)).toEqual([...MIGRATIONS.slice(1).map((m) => m.version), 98, 99])
    expect(schemaVersion(db)).toBe(99)
  })

  it('rolls back a failing migration atomically', () => {
    const db = new Database(':memory:')
    migrate(db)
    const bad: Migration[] = [...MIGRATIONS, { version: 500, name: 'bad', sql: `CREATE TABLE ok500 (id INT); THIS IS NOT SQL;` }]
    expect(() => migrate(db, bad)).toThrow()
    expect(schemaVersion(db)).toBe(LATEST_SCHEMA_VERSION)
    expect(db.prepare(`SELECT name FROM sqlite_master WHERE name='ok500'`).get()).toBeUndefined()
  })
})
