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

const readRaw = (f: string): string | null => { try { return fs.readFileSync(f, 'utf8') } catch { return null } }
const parseLock = (raw: string | null): LockInfo | null => { try { const l = JSON.parse(raw ?? '') as LockInfo; return l && typeof l.host === 'string' ? l : null } catch { return null } }
const readLock = (lockFile: string): LockInfo | null => parseLock(readRaw(lockFile))
const isMine = (h: LockInfo | null, me: LockInfo): boolean => !!h && h.host === me.host && h.pid === me.pid
const UNKNOWN_HOLDER: LockInfo = { host: 'another PC', pid: 0, at: '' }
const createExclusive = (lockFile: string, me: LockInfo): boolean => {
  try { const fd = fs.openSync(lockFile, 'wx'); try { fs.writeSync(fd, JSON.stringify(me)) } finally { fs.closeSync(fd) } return true }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false; throw e }
}
/** Replace the lock's content atomically (temp file + rename), so readers never see a truncated file. */
const writeAtomic = (lockFile: string, me: LockInfo): void => {
  const tmp = `${lockFile}.${me.host}-${me.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(me))
  fs.renameSync(tmp, lockFile)
}
/**
 * "Now" on the file server's clock: touch a probe file next to the lock and read its mtime. Comparing the lock's
 * mtime with this keeps every PC on the same clock, whatever their own clocks say.
 */
export function serverNow(lockFile: string): number {
  const probe = `${lockFile}.probe-${os.hostname()}-${process.pid}`
  try { fs.writeFileSync(probe, ''); const t = fs.statSync(probe).mtimeMs; fs.rmSync(probe, { force: true }); return t } catch { return Date.now() }
}

/**
 * Take the single-writer lock. Creation is exclusive (`wx`), so two PCs starting together cannot both win.
 * Staleness: the lock's mtime (refreshed every 30 s) compared with the file server's own clock (`serverNow`).
 * A lock that cannot be read yet (being written) but is fresh counts as held. A stale lock is renamed aside;
 * if what was moved is not the stale lock we inspected (someone re-took it meanwhile), it is put back.
 */
export function acquireLock(lockFile: string, now?: number, me: LockInfo = { host: os.hostname(), pid: process.pid, at: new Date().toISOString() }): LockResult {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (createExclusive(lockFile, me)) return { ok: true }
    const raw = readRaw(lockFile)
    const held = parseLock(raw)
    if (isMine(held, me)) { writeAtomic(lockFile, me); return { ok: true } }
    let mtime: number
    try { mtime = fs.statSync(lockFile).mtimeMs } catch { continue } // vanished meanwhile → retry create
    if ((now ?? serverNow(lockFile)) - mtime < LOCK_STALE_MS) return { ok: false, heldBy: held ?? UNKNOWN_HOLDER }
    const aside = `${lockFile}.stale-${me.host}-${me.pid}`
    try { fs.renameSync(lockFile, aside) } catch { continue } // someone else moved it first
    if (readRaw(aside) !== raw) { // we moved a fresh lock another PC had just created → give it back
      try { if (!fs.existsSync(lockFile)) fs.renameSync(aside, lockFile) } catch { /* ignore */ }
      fs.rmSync(aside, { force: true })
      return { ok: false, heldBy: readLock(lockFile) ?? UNKNOWN_HOLDER }
    }
    fs.rmSync(aside, { force: true })
  }
  const held = readLock(lockFile)
  return held && !isMine(held, me) ? { ok: false, heldBy: held } : { ok: true }
}

/** Refresh a lock this process holds. Returns ok:false if another PC has taken it over (e.g. after this PC slept). */
export function refreshLock(lockFile: string, me: LockInfo = { host: os.hostname(), pid: process.pid, at: new Date().toISOString() }): LockResult {
  const raw = readRaw(lockFile)
  const held = parseLock(raw)
  if (held && !isMine(held, me)) return { ok: false, heldBy: held }
  if (raw === null) return acquireLock(lockFile, undefined, me) // lock file was removed: re-take it exclusively
  // unreadable while we hold it: nobody else can create it while it is fresh, and writes are atomic, so it is
  // corruption of our own lock → rewrite it rather than wrongly going read-only
  if (!held) { writeAtomic(lockFile, me); return { ok: true } }
  writeAtomic(lockFile, me) // bumps mtime
  return { ok: true }
}

/** Cheap check (one read) that this process still holds the lock; used before writes. */
export function stillHoldsLock(lockFile: string): LockResult {
  const held = readLock(lockFile)
  return held && !isMine(held, { host: os.hostname(), pid: process.pid, at: '' }) ? { ok: false, heldBy: held } : { ok: true }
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
