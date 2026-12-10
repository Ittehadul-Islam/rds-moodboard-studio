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

const readLock = (lockFile: string): LockInfo | null => { try { return JSON.parse(fs.readFileSync(lockFile, 'utf8')) as LockInfo } catch { return null } }
const isMine = (h: LockInfo | null, me: LockInfo): boolean => !!h && h.host === me.host && h.pid === me.pid
const createExclusive = (lockFile: string, me: LockInfo): boolean => {
  try { const fd = fs.openSync(lockFile, 'wx'); try { fs.writeSync(fd, JSON.stringify(me)) } finally { fs.closeSync(fd) } return true }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false; throw e }
}

/**
 * Take the single-writer lock. Creation is exclusive (`wx`), so two PCs starting together cannot both win.
 * Staleness is judged by the lock file's modification time (set by the file server, refreshed every 30 s),
 * not by the clock written inside it, so PCs with different clocks agree. A stale lock is taken over by an
 * atomic rename-aside followed by another exclusive create — only one PC can win that race too.
 */
export function acquireLock(lockFile: string, now = Date.now(), me: LockInfo = { host: os.hostname(), pid: process.pid, at: new Date(now).toISOString() }): LockResult {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (createExclusive(lockFile, me)) return { ok: true }
    const held = readLock(lockFile)
    if (isMine(held, me)) { fs.writeFileSync(lockFile, JSON.stringify(me)); return { ok: true } }
    let mtime: number
    try { mtime = fs.statSync(lockFile).mtimeMs } catch { continue } // vanished meanwhile → retry create
    if (held && now - mtime < LOCK_STALE_MS) return { ok: false, heldBy: held }
    const aside = `${lockFile}.stale-${me.host}-${me.pid}`
    try { fs.renameSync(lockFile, aside); fs.rmSync(aside, { force: true }) } catch { /* someone else took it over first */ }
  }
  const held = readLock(lockFile)
  return held && !isMine(held, me) ? { ok: false, heldBy: held } : { ok: true }
}

/** Refresh a lock this process holds. Returns ok:false if another PC has taken it over (e.g. after this PC slept). */
export function refreshLock(lockFile: string, me: LockInfo = { host: os.hostname(), pid: process.pid, at: new Date().toISOString() }): LockResult {
  const held = readLock(lockFile)
  if (held && !isMine(held, me)) return { ok: false, heldBy: held }
  if (!held) return acquireLock(lockFile, Date.now(), me) // lock file was removed: re-take it exclusively
  fs.writeFileSync(lockFile, JSON.stringify(me)) // bumps mtime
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
  for (const entry of ['rds.sqlite', 'library', 'thumbs', 'recovery']) {
    const src = path.join(from, entry)
    if (fs.existsSync(src)) fs.cpSync(src, path.join(to, entry), { recursive: true })
  }
}

/** Resolve `rel` under `base`; null if the result would escape `base` (path traversal guard). */
export function resolveInside(base: string, rel: string): string | null {
  const root = path.resolve(base)
  const full = path.resolve(root, rel)
  const r = path.relative(root, full)
  return r && !r.startsWith('..') && !path.isAbsolute(r) ? full : null
}
