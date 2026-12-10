import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Layout of a data folder (can live on a shared drive):
 *   rds.sqlite        database
 *   library/          imported asset originals  (library/<segment>/<id>.<ext>)
 *   thumbs/           256px thumbnails
 *   recovery/         crash-recovery journals
 *   .lock             JSON {host,pid,at} — written while a PC has the folder open
 */
export interface DataPaths { root: string; db: string; library: string; thumbs: string; recovery: string; lock: string }

export function dataPaths(root: string): DataPaths {
  return {
    root, db: path.join(root, 'rds.sqlite'), library: path.join(root, 'library'), thumbs: path.join(root, 'thumbs'),
    recovery: path.join(root, 'recovery'), lock: path.join(root, '.lock')
  }
}

export function ensureDataFolder(root: string): DataPaths {
  const p = dataPaths(root)
  for (const d of [p.root, p.library, p.thumbs, p.recovery]) fs.mkdirSync(d, { recursive: true })
  return p
}

// ---- pointer config (always local, in Electron userData) ----
export interface AppConfig { dataDir: string; onboardingDone?: boolean; theme?: 'light' | 'dark' | 'system'; lastExportDir?: string }

export function readConfig(configFile: string, defaultDataDir: string): AppConfig {
  try {
    const raw = JSON.parse(fs.readFileSync(configFile, 'utf8')) as Partial<AppConfig>
    return { dataDir: raw.dataDir || defaultDataDir, onboardingDone: raw.onboardingDone ?? false, theme: raw.theme ?? 'system', lastExportDir: raw.lastExportDir }
  } catch {
    return { dataDir: defaultDataDir, onboardingDone: false, theme: 'system' }
  }
}

export function writeConfig(configFile: string, cfg: AppConfig): void {
  fs.mkdirSync(path.dirname(configFile), { recursive: true })
  const tmp = `${configFile}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2))
  fs.renameSync(tmp, configFile)
}

// ---- single-writer lock (shared-drive safety) ----
export interface LockInfo { host: string; pid: number; at: string }
export const LOCK_STALE_MS = 2 * 60_000 // lock refreshed every 30s; older = crashed holder

export type LockResult = { ok: true } | { ok: false; heldBy: LockInfo }

export function acquireLock(lockFile: string, now = Date.now(), me: LockInfo = { host: os.hostname(), pid: process.pid, at: new Date(now).toISOString() }): LockResult {
  try {
    const held = JSON.parse(fs.readFileSync(lockFile, 'utf8')) as LockInfo
    const age = now - new Date(held.at).getTime()
    const mine = held.host === me.host && held.pid === me.pid
    if (!mine && age < LOCK_STALE_MS) return { ok: false, heldBy: held }
  } catch { /* no lock or unreadable → take it */ }
  fs.writeFileSync(lockFile, JSON.stringify(me))
  return { ok: true }
}

export function releaseLock(lockFile: string): void {
  try {
    const held = JSON.parse(fs.readFileSync(lockFile, 'utf8')) as LockInfo
    if (held.host === os.hostname() && held.pid === process.pid) fs.rmSync(lockFile, { force: true })
  } catch { /* ignore */ }
}

/** Copy data folder contents to a new location (used by "Change data folder… → Move my data"). */
export function copyDataFolder(from: string, to: string): void {
  fs.mkdirSync(to, { recursive: true })
  if (fs.existsSync(path.join(to, 'rds.sqlite'))) throw new Error('Target folder already contains an RDS database')
  for (const entry of ['rds.sqlite', 'library', 'thumbs']) {
    const src = path.join(from, entry)
    if (fs.existsSync(src)) fs.cpSync(src, path.join(to, entry), { recursive: true })
  }
}
