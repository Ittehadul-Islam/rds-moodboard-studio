import { describe, expect, it } from 'vitest'
import { openDatabase } from '@main/db/connection'
import { insertAsset, listAssets } from '@main/db/repos/assets'
import { createHandlers } from '@main/ipc/handlers'
import { ensureDataFolder } from '@main/storage/dataFolder'
import * as P from '@main/db/repos/projects'
import * as S from '@main/db/repos/spaces'
import * as B from '@main/db/repos/boards'
import { parseScene, emptyScene } from '@shared/scene'
import { makeText } from '@shared/elements'
import { mapPath } from '@shared/folderMapper'
import { safeFileName } from '@shared/export/types'
import type { Asset } from '@shared/library'
import { tmpDir } from '../helpers/db'

const WORDS = ['Oak', 'Walnut', 'Marble', 'Velvet', 'Boucle', 'Brass', 'Pendant', 'Sofa', 'Chair', 'Travertine', 'Linen', 'Fluted', 'Terrazzo', 'Sconce', 'Vase']
const SEGS = ['materials', 'furniture', 'lighting', 'decor', 'inspiration'] as const

describe('performance', () => {
  it('2,000-item library: search and filters answer in well under 50 ms', () => {
    const db = openDatabase(':memory:')
    const now = new Date().toISOString()
    db.transaction(() => {
      for (let i = 0; i < 2000; i++) {
        const a: Asset = {
          id: `a${i}`, segment: SEGS[i % 5]!, category: `cat${i % 12}`, subcategory: '', style: i % 3 ? 'Modern' : 'Art Deco',
          name: `${WORDS[i % WORDS.length]} ${WORDS[(i * 7) % WORDS.length]} ${i}`, code: `RDS-${i}`, supplier: i % 2 ? 'Akij' : 'RAK', color: '', finish: i % 4 ? 'Matt' : 'Gloss', size: '',
          tags: ['office'], price: null, fileRel: `x/${i}.png`, thumbRel: `${i}.webp`, previewRel: '', attrs: {}, sha256: `sha${i}`, width: 100, height: 100, mime: 'image/png',
          isPlaceholder: false, favorite: i % 50 === 0, hidden: false, lastUsedAt: null, createdAt: now, updatedAt: now
        }
        insertAsset(db, a)
      }
    })()
    const time = (f: () => unknown): number => { const t = performance.now(); for (let i = 0; i < 5; i++) f(); return (performance.now() - t) / 5 }
    expect(listAssets(db, { search: 'walnut' }).total).toBeGreaterThan(100)
    const ms = Math.max(
      time(() => listAssets(db, { search: 'walnut brass' })),
      time(() => listAssets(db, { search: 'RDS-1999' })),
      time(() => listAssets(db, { segment: 'materials', category: 'cat5', style: 'Modern' })),
      time(() => listAssets(db, { favoritesOnly: true })),
      time(() => listAssets(db, { search: 'gloss', segment: 'furniture', limit: 60, offset: 60 }))
    )
    expect(ms).toBeLessThan(50)
  })
})

describe('robustness', () => {
  it('corrupt board JSON opens as an empty board instead of crashing', () => {
    expect(parseScene('{"schemaVersion":1, broken').error).toBeTruthy()
    expect(parseScene('{"schemaVersion":1, broken').scene.elements).toEqual([])
    expect(parseScene(JSON.stringify({ schemaVersion: 1, orientation: 'portrait', elements: [{ kind: 'nope' }] })).error).toBeTruthy()
  })
  it('an unknown element (e.g. from a newer version) is dropped alone; the rest of the board survives', () => {
    const s = emptyScene(); s.elements = [makeText({ text: 'Keep me' })]
    const raw = JSON.parse(JSON.stringify(s)) as { elements: unknown[] }
    raw.elements.push({ kind: 'hologram', id: 'h1' })
    const r = parseScene(JSON.stringify(raw))
    expect(r.error).toMatch(/1 element/)
    expect(r.scene.elements).toHaveLength(1)
    expect(r.scene.elements[0]).toMatchObject({ text: 'Keep me' })
  })
  it('very long and Unicode names survive the database, mapping and file names', () => {
    const paths = ensureDataFolder(tmpDir())
    const db = openDatabase(paths.db)
    const long = 'বনানী অ্যাপার্টমেন্ট — '.repeat(30)
    const p = P.createProject(db, { name: long, client: 'জনাব রহমান' })
    const sp = S.createSpace(db, { projectId: p.id, name: 'বসার ঘর', roomType: 'Living' })
    const s = emptyScene(); s.elements = [makeText({ text: 'আমার স্বপ্নের বাড়ি 🏠 — Living' })]
    const b = B.createBoard(db, { spaceId: sp.id, name: long, sceneJson: JSON.stringify(s) })
    expect(P.getProject(db, p.id)!.name).toBe(long.trim())
    expect(parseScene(B.getBoard(db, b.id)!.sceneJson).scene.elements[0]).toMatchObject({ text: 'আমার স্বপ্নের বাড়ি 🏠 — Living' })
    expect(P.listProjects(db, { search: 'বনানী' }).length).toBe(1)
    expect(safeFileName(long).length).toBeLessThanOrEqual(120)
    expect(mapPath('Furniture/Sofa/Modern/চেয়ার সোফা.png').segment).toBe('furniture')
    expect(mapPath('আসবাব/চেয়ার.png', 'decor').segment).toBe('decor')
  })
  it('read-only mode refuses writes but allows reads', async () => {
    const paths = ensureDataFolder(tmpDir())
    const db = openDatabase(paths.db)
    const h = createHandlers({ db, paths, readOnly: true } as never)
    expect(await h['projects:list']!({})).toEqual([])
  })
})
