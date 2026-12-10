import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { openDatabase } from './db/connection'
import { syncCustomSegments } from './db/repos/imports'
import { setCustomSegments } from '@shared/taxonomy'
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

function waitFor(cond: () => boolean, ms: number): void {
  const until = Date.now() + ms
  const tick = new Int32Array(new SharedArrayBuffer(4))
  while (!cond() && Date.now() < until) Atomics.wait(tick, 0, 0, 250)
}

export function openDataDir(base: Pick<AppContext, 'configFile' | 'config' | 'version'>): AppContext {
  const paths = ensureDataFolder(base.config.dataDir)
  const lock = acquireLock(paths.lock)
  // another PC holds the folder: always read-only. If it is still creating a brand-new database, wait briefly for
  // it; if none appears, show an empty read-only library rather than writing next to the other PC.
  if (!lock.ok) waitFor(() => fs.existsSync(paths.db), 10_000)
  const readOnly = !lock.ok
  const db = readOnly && !fs.existsSync(paths.db) ? openDatabase(':memory:') : openDatabase(paths.db, { readonly: readOnly })
  if (!readOnly) { purgeTrash(db); seedPlaceholders(db, paths) }
  try { syncCustomSegments(db) } catch { setCustomSegments([]) } // read-only copy of an older database: no custom segments yet
  return {
    ...base, db, paths, readOnly,
    lockHeldBy: lock.ok ? null : `${lock.heldBy.host === os.hostname() ? 'another window on this PC' : lock.heldBy.host}`
  }
}
