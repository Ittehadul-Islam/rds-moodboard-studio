import { beforeEach, describe, expect, it } from 'vitest'
import type { DB } from '@main/db/connection'
import * as P from '@main/db/repos/projects'
import * as S from '@main/db/repos/spaces'
import * as B from '@main/db/repos/boards'
import * as T from '@main/db/repos/trash'
import { listHistory, logHistory } from '@main/db/repos/history'
import { getSetting, setSetting } from '@main/db/repos/settings'
import { emptyScene } from '@shared/scene'
import { memDb } from '../helpers/db'

let db: DB
beforeEach(() => { db = memDb() })

function sceneWithAssets(...ids: string[]): string {
  const s = emptyScene()
  s.elements = ids.map((assetId, i) => ({
    id: `e${i}`, name: `Item ${i}`, segment: 'furniture', kind: 'image', assetId, x: 0, y: 0, w: 10, h: 10, rotation: 0, opacity: 1,
    locked: false, hidden: false, groupId: null, shadow: null, mask: 'none', radius: 0, crop: null,
    meta: { code: '', supplier: '', finish: '', notes: '', category: '', colorTemp: '' },
    label: { visible: false, fontFamily: 'Montserrat', fontSize: 3, color: '#000', uppercase: true, width: null }, glow: false
  }))
  return JSON.stringify(s)
}

describe('projects', () => {
  it('creates, reads, updates, lists with filters', () => {
    const a = P.createProject(db, { name: 'Gulshan Residence', client: 'Mr. Rahman', style: 'Art Deco', date: '2026-01-05' })
    P.createProject(db, { name: 'বনানী অ্যাপার্টমেন্ট', client: 'Ms. Akter', style: 'Japandi', date: '2026-06-01' })
    expect(P.getProject(db, a.id)?.client).toBe('Mr. Rahman')
    expect(P.listProjects(db).length).toBe(2)
    expect(P.listProjects(db, { search: 'gulshan' }).map((p) => p.id)).toEqual([a.id])
    expect(P.listProjects(db, { search: 'বনানী' }).length).toBe(1)
    expect(P.listProjects(db, { client: 'Ms. Akter' }).length).toBe(1)
    expect(P.listProjects(db, { style: 'Art Deco' }).length).toBe(1)
    expect(P.listProjects(db, { dateFrom: '2026-03-01' }).length).toBe(1)
    expect(P.listProjects(db, { dateTo: '2026-03-01' }).length).toBe(1)
    expect(P.listClients(db)).toEqual(['Mr. Rahman', 'Ms. Akter'])
    const u = P.updateProject(db, a.id, { location: 'Dhaka' })
    expect(u.location).toBe('Dhaka')
    expect(() => P.updateProject(db, a.id, { name: '  ' })).toThrow()
    expect(() => P.updateProject(db, 'nope', { name: 'x' })).toThrow()
  })

  it('rejects empty names and handles very long names', () => {
    expect(() => P.createProject(db, { name: '   ' })).toThrow()
    const long = 'L'.repeat(5000)
    expect(P.createProject(db, { name: long }).name).toBe(long)
  })

  it('archives and hides archived unless requested', () => {
    const a = P.createProject(db, { name: 'A' })
    P.setProjectArchived(db, a.id, true)
    expect(P.listProjects(db).length).toBe(0)
    expect(P.listProjects(db, { includeArchived: true })[0]?.archived).toBe(true)
    P.setProjectArchived(db, a.id, false)
    expect(P.listProjects(db).length).toBe(1)
  })

  it('summarises counts, top status, cover thumb; filters by status', () => {
    const p = P.createProject(db, { name: 'P' })
    const s = S.createSpace(db, { projectId: p.id, name: 'Living', roomType: 'Living' })
    const b1 = B.createBoard(db, { spaceId: s.id, name: 'v1' })
    B.createBoard(db, { spaceId: s.id, name: 'v2' })
    B.saveBoard(db, b1.id, { status: 'Presented', thumb: 'data:image/png;base64,AA' })
    const [sum] = P.listProjects(db)
    expect(sum).toMatchObject({ spaceCount: 1, boardCount: 2, topStatus: 'Presented', coverThumb: 'data:image/png;base64,AA' })
    expect(P.listProjects(db, { status: 'Presented' }).length).toBe(1)
    expect(P.listProjects(db, { status: 'Approved' }).length).toBe(0)
  })

  it('duplicates deeply (spaces + boards + usage)', () => {
    const p = P.createProject(db, { name: 'Src' })
    const s = S.createSpace(db, { projectId: p.id, name: 'Dining', roomType: 'Dining' })
    B.createBoard(db, { spaceId: s.id, name: 'b', sceneJson: sceneWithAssets('asset1') })
    const c = P.duplicateProject(db, p.id)
    expect(c.name).toBe('Src (copy)')
    const cs = S.listSpaces(db, c.id)
    expect(cs.length).toBe(1)
    const cb = B.listBoards(db, cs[0]!.id)
    expect(cb.length).toBe(1)
    expect(db.prepare('SELECT COUNT(*) n FROM asset_usage WHERE asset_id=?').get('asset1')).toEqual({ n: 2 })
    expect(() => P.duplicateProject(db, 'missing')).toThrow()
  })
})

describe('spaces & boards', () => {
  it('orders spaces and updates them', () => {
    const p = P.createProject(db, { name: 'P' })
    const a = S.createSpace(db, { projectId: p.id, name: '', roomType: 'Kitchen' })
    const b = S.createSpace(db, { projectId: p.id, name: 'Bath', roomType: 'Toilet/Bath' })
    expect(a.name).toBe('Kitchen')
    expect(S.listSpaces(db, p.id).map((s) => s.id)).toEqual([a.id, b.id])
    S.updateSpace(db, b.id, { sort: -1 })
    expect(S.listSpaces(db, p.id)[0]?.id).toBe(b.id)
    expect(() => S.updateSpace(db, 'x', { name: 'y' })).toThrow()
    expect(S.getSpace(db, 'x')).toBeNull()
  })

  it('saves boards, tracks asset usage, duplicates as new version', () => {
    const p = P.createProject(db, { name: 'P' })
    const s = S.createSpace(db, { projectId: p.id, name: 'L', roomType: 'Living' })
    const b = B.createBoard(db, { spaceId: s.id, name: 'Living board', orientation: 'landscape' })
    expect(b.orientation).toBe('landscape')
    B.saveBoard(db, b.id, { sceneJson: sceneWithAssets('a1', 'a2', 'a1') })
    expect(B.assetIdsInScene(B.getBoard(db, b.id)!.sceneJson).sort()).toEqual(['a1', 'a2'])
    expect((db.prepare('SELECT COUNT(*) n FROM asset_usage WHERE board_id=?').get(b.id) as { n: number }).n).toBe(2)
    const d = B.duplicateBoard(db, b.id)
    expect(d.name).toBe('Living board v2')
    expect(B.listBoards(db, s.id).length).toBe(2)
    expect(B.listProjectBoards(db, p.id).length).toBe(2)
    expect(() => B.saveBoard(db, 'x', {})).toThrow()
    expect(() => B.duplicateBoard(db, 'x')).toThrow()
    expect(B.getBoard(db, 'x')).toBeNull()
  })

  it('creates versions on status change; restores with a safety snapshot', () => {
    const p = P.createProject(db, { name: 'P' })
    const s = S.createSpace(db, { projectId: p.id, name: 'L', roomType: 'Living' })
    const b = B.createBoard(db, { spaceId: s.id, name: 'B' })
    const v1 = B.createVersion(db, b.id, 'first')
    B.saveBoard(db, b.id, { sceneJson: sceneWithAssets('zz') })
    B.saveBoard(db, b.id, { status: 'Approved' })
    expect(B.listVersions(db, b.id).map((v) => v.label)).toEqual(['Status → Approved', 'first'])
    const restored = B.restoreVersion(db, v1.id)
    expect(B.assetIdsInScene(restored.sceneJson)).toEqual([])
    expect(B.listVersions(db, b.id)[0]?.label).toBe('Before restore')
    expect(() => B.restoreVersion(db, 'nope')).toThrow()
    expect(() => B.createVersion(db, 'nope', 'x')).toThrow()
    expect(B.createVersion(db, b.id, '  ').label).toBe('Saved version')
  })
})

describe('versions', () => {
  it('skipIfSame does not add a duplicate "Before repair" version on every open', () => {
    const p = P.createProject(db, { name: 'V' })
    const s = S.createSpace(db, { projectId: p.id, name: 'L', roomType: 'Living' })
    const b = B.createBoard(db, { spaceId: s.id, name: 'B' })
    const v1 = B.createVersion(db, b.id, 'Before repair', { skipIfSame: true })
    const v2 = B.createVersion(db, b.id, 'Before repair', { skipIfSame: true })
    expect(v2.id).toBe(v1.id)
    expect(B.listVersions(db, b.id)).toHaveLength(1)
  })
})

describe('trash', () => {
  it('restoring a board from a trashed space/project brings the parents back (never hidden, never purged with them)', () => {
    const p = P.createProject(db, { name: 'P2' })
    const s = S.createSpace(db, { projectId: p.id, name: 'Bed', roomType: 'Master Bed' })
    const b = B.createBoard(db, { spaceId: s.id, name: 'Opt A' })
    T.moveToTrash(db, 'board', b.id)
    T.moveToTrash(db, 'space', s.id)
    T.moveToTrash(db, 'project', p.id)
    T.restoreFromTrash(db, 'board', b.id)
    expect(T.listTrash(db)).toEqual([])
    expect(B.listBoards(db, s.id).map((x) => x.id)).toEqual([b.id])
    expect(P.listProjects(db).map((x) => x.id)).toContain(p.id)
    T.purgeTrash(db, new Date(Date.now() + 31 * 86_400_000))
    expect(B.getBoard(db, b.id)).not.toBeNull()
  })
  it('moves, lists, restores, deletes forever with cascade, purges after 30 days', () => {
    const p = P.createProject(db, { name: 'P' })
    const s = S.createSpace(db, { projectId: p.id, name: 'L', roomType: 'Living' })
    const b = B.createBoard(db, { spaceId: s.id, name: 'B' })
    T.moveToTrash(db, 'board', b.id)
    expect(B.listBoards(db, s.id)).toEqual([])
    const [item] = T.listTrash(db)
    expect(item).toMatchObject({ entityType: 'board', id: b.id, name: 'B' })
    expect(new Date(item!.purgeAt).getTime() - new Date(item!.deletedAt).getTime()).toBe(30 * 86_400_000)
    T.restoreFromTrash(db, 'board', b.id)
    expect(B.listBoards(db, s.id).length).toBe(1)

    T.moveToTrash(db, 'project', p.id)
    expect(P.listProjects(db)).toEqual([])
    expect(T.purgeTrash(db)).toBe(0)
    expect(T.purgeTrash(db, new Date(Date.now() + 31 * 86_400_000))).toBe(1)
    expect(P.getProject(db, p.id)).toBeNull()
    expect(B.getBoard(db, b.id)).toBeNull() // cascade
    expect(() => T.moveToTrash(db, 'space', 'nope')).toThrow()
  })

  it('deleteForever cascades versions', () => {
    const p = P.createProject(db, { name: 'P' })
    const s = S.createSpace(db, { projectId: p.id, name: 'L', roomType: 'Living' })
    const b = B.createBoard(db, { spaceId: s.id, name: 'B' })
    B.createVersion(db, b.id, 'v')
    T.deleteForever(db, 'space', s.id)
    expect(db.prepare('SELECT COUNT(*) n FROM board_versions').get()).toEqual({ n: 0 })
  })
})

describe('history & settings', () => {
  it('logs newest first and caps size', () => {
    for (let i = 0; i < 510; i++) logHistory(db, { entityType: 'project', entityId: String(i), label: `p${i}`, action: 'x' })
    const h = listHistory(db, 5)
    expect(h[0]?.label).toBe('p509')
    expect((db.prepare('SELECT COUNT(*) n FROM recent_history').get() as { n: number }).n).toBe(500)
  })
  it('round-trips settings with fallback', () => {
    expect(getSetting(db, 'k', 7)).toBe(7)
    setSetting(db, 'k', { a: 1 }); setSetting(db, 'k', { a: 2 })
    expect(getSetting(db, 'k', {})).toEqual({ a: 2 })
    db.prepare(`INSERT INTO settings VALUES ('bad','{')`).run()
    expect(getSetting(db, 'bad', 'fb')).toBe('fb')
  })
})
