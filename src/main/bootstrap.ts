import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { openDatabase } from './db/connection'
import { purgeTrash } from './db/repos/trash'
import { seedPlaceholders } from './library/seed'
import type { AppContext } from './context'
import { acquireLock, ensureDataFolder, readConfig } from './storage/dataFolder'

export interface BootOptions { userDataDir: string; defaultDataDir: string; version: string; dataDirOverride?: string }

/** Open the data folder: lock → DB (read-only if another PC holds the lock) → purge expired trash. */
export function openContext(o: BootOptions): AppContext {
  const configFile = path.join(o.userDataDir, 'config.json')
  const config = readConfig(configFile, o.defaultDataDir)
  if (o.dataDirOverride) config.dataDir = o.dataDirOverride
  return openDataDir({ configFile, config, version: o.version })
}

export function openDataDir(base: Pick<AppContext, 'configFile' | 'config' | 'version'>): AppContext {
  const paths = ensureDataFolder(base.config.dataDir)
  const lock = acquireLock(paths.lock)
  const dbExists = fs.existsSync(paths.db)
  const readOnly = !lock.ok && dbExists
  const db = openDatabase(paths.db, { readonly: readOnly })
  if (!readOnly) { purgeTrash(db); seedPlaceholders(db, paths) }
  return {
    ...base, db, paths, readOnly,
    lockHeldBy: lock.ok ? null : `${lock.heldBy.host === os.hostname() ? 'another window on this PC' : lock.heldBy.host}`
  }
}
