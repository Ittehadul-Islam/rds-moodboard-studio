import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { acquireLock, refreshLock, serverNow, stillHoldsLock, copyDataFolder, dataPaths, ensureDataFolder, LOCK_STALE_MS, readConfig, releaseLock, writeConfig } from '@main/storage/dataFolder'
import { clearJournal, pendingRecoveries, readJournal, writeJournal } from '@main/storage/recovery'
import { openContext } from '@main/bootstrap'
import { createHandlers, isWriteChannel } from '@main/ipc/handlers'
import { tmpDir } from '../helpers/db'

describe('data folder', () => {
  it('creates layout and reads/writes config with defaults', () => {
    const root = tmpDir()
    const p = ensureDataFolder(path.join(root, 'data'))
    expect(fs.existsSync(p.library) && fs.existsSync(p.thumbs) && fs.existsSync(p.recovery)).toBe(true)
    const cfgFile = path.join(root, 'cfg', 'config.json')
    expect(readConfig(cfgFile, '/def')).toEqual({ dataDir: '/def', onboardingDone: false, theme: 'system' })
    writeConfig(cfgFile, { dataDir: '/x', onboardingDone: true, theme: 'dark' })
    expect(readConfig(cfgFile, '/def')).toEqual({ dataDir: '/x', onboardingDone: true, theme: 'dark' })
  })

  it('lock: blocks other hosts, allows stale takeover and same holder', () => {
    const lock = dataPaths(tmpDir()).lock
    const now = Date.now()
    const other = { host: 'OTHER-PC', pid: 1, at: new Date(now).toISOString() }
    expect(acquireLock(lock, now, other)).toEqual({ ok: true })
    const t = fs.statSync(lock).mtimeMs // staleness is measured from the file's mtime (a few ms after `now` on Windows)
    const res = acquireLock(lock, t + 1000)
    expect(res.ok).toBe(false)
    expect(acquireLock(lock, t + LOCK_STALE_MS + 1)).toEqual({ ok: true })
    expect(acquireLock(lock, t + LOCK_STALE_MS + 2)).toEqual({ ok: true })
    releaseLock(lock)
    expect(fs.existsSync(lock)).toBe(false)
  })

  it('lock: staleness follows file mtime (not the clock written inside) and refresh detects a takeover', () => {
    const lock = dataPaths(tmpDir()).lock
    const now = Date.now()
    // other PC's clock is 10 minutes behind, but it refreshed the file just now → still held
    expect(acquireLock(lock, now, { host: 'SKEWED-PC', pid: 7, at: new Date(now - 600_000).toISOString() })).toEqual({ ok: true })
    expect(acquireLock(lock, now).ok).toBe(false)
    // this PC holds it, sleeps, another PC takes over the stale lock → refresh reports the loss
    fs.rmSync(lock)
    expect(acquireLock(lock)).toEqual({ ok: true })
    expect(refreshLock(lock)).toEqual({ ok: true })
    const old = new Date(Date.now() - LOCK_STALE_MS - 5000); fs.utimesSync(lock, old, old)
    expect(acquireLock(lock, Date.now(), { host: 'PC-B', pid: 2, at: new Date().toISOString() })).toEqual({ ok: true })
    const r = refreshLock(lock)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.heldBy.host).toBe('PC-B')
    expect(fs.readdirSync(path.dirname(lock)).filter((f) => f.includes('.stale-'))).toEqual([])
  })

  it('lock: a fresh but half-written lock counts as held; a local clock far ahead cannot steal a live lock', () => {
    const lock = dataPaths(tmpDir()).lock
    fs.writeFileSync(lock, '') // another PC between create and write
    const r = acquireLock(lock)
    expect(r.ok).toBe(false)
    expect(fs.readFileSync(lock, 'utf8')).toBe('')
    // live lock of PC-B; this PC's clock is 3 min ahead — default staleness uses the file server's clock
    fs.writeFileSync(lock, JSON.stringify({ host: 'PC-B', pid: 2, at: new Date().toISOString() }))
    expect(serverNow(lock) - fs.statSync(lock).mtimeMs).toBeLessThan(LOCK_STALE_MS)
    expect(acquireLock(lock).ok).toBe(false)
    expect(refreshLock(lock).ok).toBe(false)
    expect(stillHoldsLock(lock).ok).toBe(false)
    expect(fs.readdirSync(path.dirname(lock)).filter((f) => /\.(probe|tmp|stale)/.test(f))).toEqual([])
  })

  it('lock: our own corrupted lock is repaired on refresh instead of going read-only', () => {
    const lock = dataPaths(tmpDir()).lock
    expect(acquireLock(lock)).toEqual({ ok: true })
    fs.writeFileSync(lock, '{garbage')
    expect(refreshLock(lock)).toEqual({ ok: true })
    expect(stillHoldsLock(lock)).toEqual({ ok: true })
  })

  it('copies a data folder and refuses to overwrite an existing DB', () => {
    const a = ensureDataFolder(tmpDir()); fs.writeFileSync(a.db, 'db'); fs.writeFileSync(path.join(a.library, 'x.png'), 'img'); fs.writeFileSync(path.join(a.recovery, 'b1.json'), '{}')
    const b = tmpDir()
    copyDataFolder(a.root, b)
    expect(fs.readFileSync(path.join(b, 'library', 'x.png'), 'utf8')).toBe('img')
    expect(fs.existsSync(path.join(b, 'recovery', 'b1.json'))).toBe(true) // pending crash journals move too
    expect(() => copyDataFolder(a.root, b)).toThrow()
  })
})

describe('recovery journal', () => {
  it('reports only journals newer than the DB and cleans up the rest', () => {
    const dir = tmpDir()
    writeJournal(dir, { boardId: 'b1', sceneJson: '{}', at: '2026-01-02T00:00:00.000Z' })
    writeJournal(dir, { boardId: 'b2', sceneJson: '{}', at: '2026-01-01T00:00:00.000Z' })
    writeJournal(dir, { boardId: 'gone', sceneJson: '{}', at: '2026-01-01T00:00:00.000Z' })
    fs.writeFileSync(path.join(dir, 'corrupt.json'), '{{')
    const dbAt: Record<string, string> = { b1: '2026-01-01T00:00:00.000Z', b2: '2026-01-05T00:00:00.000Z' }
    const p = pendingRecoveries(dir, (id) => dbAt[id] ?? null)
    expect(p.map((j) => j.boardId)).toEqual(['b1'])
    expect(fs.readdirSync(dir)).toEqual(['b1.json'])
    expect(readJournal(dir, 'b1')?.sceneJson).toBe('{}')
    clearJournal(dir, 'b1')
    expect(readJournal(dir, 'b1')).toBeNull()
    expect(pendingRecoveries(path.join(dir, 'missing'), () => null)).toEqual([])
  })
})

describe('IPC handlers (no Electron)', () => {
  it('full flow: project → space → board → journal → recover → trash', () => {
    const ud = tmpDir()
    const ctx = openContext({ userDataDir: ud, defaultDataDir: path.join(ud, 'data'), version: '0.0.0-test' })
    const h = createHandlers(ctx)
    expect(h['app:info']!().readOnly).toBe(false)
    h['app:setTheme']!('dark'); h['app:setOnboardingDone']!(true)
    expect(h['app:info']!()).toMatchObject({ theme: 'dark', onboardingDone: true })
    const p = h['projects:create']!({ name: 'Flow' })
    h['projects:update']!(p.id, { client: 'C' })
    expect(h['projects:clients']!()).toEqual(['C'])
    expect(h['projects:get']!(p.id)?.client).toBe('C')
    const s = h['spaces:create']!({ projectId: p.id, name: 'Living', roomType: 'Living' })
    h['spaces:update']!(s.id, { name: 'Living Rm' })
    expect(h['spaces:list']!(p.id)[0]?.name).toBe('Living Rm')
    const b = h['boards:create']!({ spaceId: s.id, name: 'B' })
    expect(h['boards:list']!(s.id).length).toBe(1)
    expect(h['boards:listProject']!(p.id).length).toBe(1)
    h['boards:journal']!(b.id, JSON.stringify({ crash: true }))
    expect(h['boards:recoveries']!()).toEqual([expect.objectContaining({ boardId: b.id, boardName: 'B' })])
    h['boards:recover']!(b.id, true)
    expect(h['boards:get']!(b.id)?.sceneJson).toBe('{"crash":true}')
    expect(h['versions:list']!(b.id)[0]?.label).toBe('Before crash recovery')
    h['boards:journal']!(b.id, '{}'); h['boards:save']!(b.id, { sceneJson: '{"saved":1}' })
    expect(h['boards:recoveries']!()).toEqual([])
    const v = h['versions:create']!(b.id, 'manual')
    h['versions:restore']!(v.id)
    h['boards:duplicate']!(b.id)
    h['projects:duplicate']!(p.id)
    h['projects:archive']!(p.id, true)
    expect(h['projects:list']!({}).length).toBe(1)
    h['trash:move']!('board', b.id)
    expect(h['trash:list']!().length).toBe(1)
    h['trash:restore']!('board', b.id)
    h['trash:deleteForever']!('board', b.id)
    expect(h['history:list']!(100).length).toBeGreaterThan(5)
    expect(isWriteChannel('boards:save')).toBe(true)
    expect(isWriteChannel('boards:get')).toBe(false)
    ctx.db.close()
  })

  it('opens read-only when another PC holds the lock', () => {
    const ud = tmpDir(); const dataDir = path.join(ud, 'data')
    const c1 = openContext({ userDataDir: ud, defaultDataDir: dataDir, version: 't' }); c1.db.close()
    fs.writeFileSync(path.join(dataDir, '.lock'), JSON.stringify({ host: `${os.hostname()}-other`, pid: 1, at: new Date().toISOString() }))
    const c2 = openContext({ userDataDir: ud, defaultDataDir: '/ignored', version: 't', dataDirOverride: dataDir })
    expect(c2.readOnly).toBe(true)
    expect(c2.lockHeldBy).toContain('-other')
    c2.db.close()
  })
})
