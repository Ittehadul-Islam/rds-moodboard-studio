import { beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import type { DB } from '@main/db/connection'
import { openDatabase } from '@main/db/connection'
import { ensureDataFolder, type DataPaths } from '@main/storage/dataFolder'
import { importProcessed, sha256 } from '@main/library/store'
import * as P from '@main/db/repos/projects'
import * as S from '@main/db/repos/spaces'
import * as B from '@main/db/repos/boards'
import { savePalette, listPalettes } from '@main/db/repos/palettes'
import { saveBrandKit, getBrandKit } from '@main/db/repos/brand'
import { countAssets, getAsset } from '@main/db/repos/assets'
import { exportProject, importProject, remapScene, isRdsFile } from '@main/backup/rdsmood'
import { exportLibrary, importLibrary } from '@main/backup/rdslib'
import { openZip, safeRel, writeZip } from '@main/backup/zip'
import { emptyScene, parseScene } from '@shared/scene'
import { makeImage, makeText } from '@shared/elements'
import { defaultBrandKit } from '@shared/brand'
import type { ProcessedImage } from '@shared/library'
import { tmpDir } from '../helpers/db'

const img = (name: string, content = name): ProcessedImage => {
  const bytes = new TextEncoder().encode(content)
  return { bytes, fileName: name, ext: path.extname(name), sha256: sha256(bytes), width: 400, height: 300, mime: 'image/png', thumb: new Uint8Array([1]), preview: new Uint8Array([2]), color: '#aabbcc' }
}
function pc(): { db: DB; paths: DataPaths } { const paths = ensureDataFolder(tmpDir()); return { paths, db: openDatabase(paths.db) } }

let A: ReturnType<typeof pc>, Bpc: ReturnType<typeof pc>
beforeEach(() => { A = pc(); Bpc = pc() })

function seedProject(): { projectId: string; boardId: string; assetIds: string[] } {
  const { db, paths } = A
  const [sofa, marble] = importProcessed(db, paths, [img('sofa.png'), img('marble.jpg', 'M')], { segment: 'furniture', category: 'sofa' }).created
  const p = P.createProject(db, { name: 'Gulshan Residence', client: 'Mr. Rahman' })
  const sp = S.createSpace(db, { projectId: p.id, name: 'বসার ঘর', roomType: 'Living' })
  const s = emptyScene(); s.elements = [makeImage(sofa!.id, 'Sofa', 'furniture'), makeImage(marble!.id, 'Marble', 'materials'), makeText({ text: 'Living' })]
  const b = B.createBoard(db, { spaceId: sp.id, name: 'v1', sceneJson: JSON.stringify(s) })
  B.createVersion(db, b.id, 'First')
  return { projectId: p.id, boardId: b.id, assetIds: [sofa!.id, marble!.id] }
}

describe('.rdsmood project backup', () => {
  it('round-trips a project to another PC with its assets, versions and Unicode names', async () => {
    const { projectId, boardId, assetIds } = seedProject()
    const file = path.join(tmpDir(), 'Gulshan.rdsmood')
    const ex = await exportProject(A.db, A.paths, projectId, file, '0.1.0')
    expect(ex).toMatchObject({ boards: 1, assets: 2, missing: [] })
    expect(isRdsFile(file)).toBe('rdsmood')
    const r = await importProject(Bpc.db, Bpc.paths, file)
    expect(r).toMatchObject({ projectId, name: 'Gulshan Residence', boards: 1, assetsAdded: 2, assetsReused: 0, renamed: false })
    const board = B.getBoard(Bpc.db, boardId)!
    expect(parseScene(board.sceneJson).scene.elements).toHaveLength(3)
    expect(S.listSpaces(Bpc.db, projectId)[0]!.name).toBe('বসার ঘর')
    expect(B.listVersions(Bpc.db, boardId)).toHaveLength(1)
    for (const id of assetIds) {
      const a = getAsset(Bpc.db, id)!
      expect(fs.existsSync(path.join(Bpc.paths.library, a.fileRel))).toBe(true)
      expect(fs.existsSync(path.join(Bpc.paths.thumbs, a.thumbRel))).toBe(true)
    }
    // usage tracked so "delete in-use asset" warns on the other PC too
    expect(Bpc.db.prepare('SELECT COUNT(*) n FROM asset_usage').get()).toEqual({ n: 2 })
  })

  it('importing into the same library makes a renamed copy and reuses assets', async () => {
    const { projectId } = seedProject()
    const file = path.join(tmpDir(), 'p.rdsmood')
    await exportProject(A.db, A.paths, projectId, file, '0.1.0')
    const r = await importProject(A.db, A.paths, file)
    expect(r.renamed).toBe(true); expect(r.projectId).not.toBe(projectId)
    expect(r.name).toBe('Gulshan Residence (imported)')
    expect(r.assetsReused).toBe(2); expect(r.assetsAdded).toBe(0)
    expect(B.listProjectBoards(A.db, r.projectId)).toHaveLength(1)
  })

  it('maps assets by file hash when the other PC already has the same image under another id', async () => {
    const { projectId } = seedProject()
    const pre = importProcessed(Bpc.db, Bpc.paths, [img('sofa-local.png', 'sofa.png')], { segment: 'furniture', category: 'sofa' }).created[0]!
    const file = path.join(tmpDir(), 'p.rdsmood')
    await exportProject(A.db, A.paths, projectId, file, '0.1.0')
    const r = await importProject(Bpc.db, Bpc.paths, file)
    expect(r.assetsReused).toBe(1)
    const scene = parseScene(B.getBoard(Bpc.db, B.listProjectBoards(Bpc.db, r.projectId)[0]!.id)!.sceneJson).scene
    expect(scene.elements.some((e) => e.kind === 'image' && e.assetId === pre.id)).toBe(true)
  })

  it('rejects wrong files, newer versions and unsafe paths', async () => {
    const dir = tmpDir()
    const notZip = path.join(dir, 'x.rdsmood'); fs.writeFileSync(notZip, 'hello')
    await expect(importProject(Bpc.db, Bpc.paths, notZip)).rejects.toThrow()
    const wrong = path.join(dir, 'w.rdsmood'); await writeZip(wrong, [{ name: 'readme.txt', data: 'x' }])
    await expect(importProject(Bpc.db, Bpc.paths, wrong)).rejects.toThrow(/not an RDS project/)
    const newer = path.join(dir, 'n.rdsmood'); await writeZip(newer, [{ name: 'manifest.json', data: JSON.stringify({ format: 'rdsmood', version: 99 }) }, { name: 'project.json', data: '{}' }])
    await expect(importProject(Bpc.db, Bpc.paths, newer)).rejects.toThrow(/newer version/)
    expect(() => safeRel('../evil.png')).toThrow(); expect(() => safeRel('C:/x')).toThrow(); expect(() => safeRel('/abs')).toThrow()
    expect(safeRel('furniture\\a.png')).toBe('furniture/a.png')
    expect(remapScene('not json', new Map([['a', 'b']]))).toBe('not json')
    await expect(exportProject(A.db, A.paths, 'nope', path.join(dir, 'z.rdsmood'), '0')).rejects.toThrow(/not found/)
  })

  it('reports missing files instead of failing', async () => {
    const { projectId, assetIds } = seedProject()
    const a = getAsset(A.db, assetIds[0]!)!
    fs.rmSync(path.join(A.paths.library, a.fileRel))
    const file = path.join(tmpDir(), 'p.rdsmood')
    const ex = await exportProject(A.db, A.paths, projectId, file, '0.1.0')
    expect(ex.missing).toEqual([`files/library/${a.fileRel}`])
    const r = await importProject(Bpc.db, Bpc.paths, file)
    expect(r.assetsAdded).toBe(1) // the broken one is skipped, its element shows "Missing image"
  })
})

describe('.rdslib library sync', () => {
  it('exports imported items, palettes and brand kit; merges without duplicates', async () => {
    importProcessed(A.db, A.paths, [img('a.png'), img('b.png', 'B'), img('logo.svg', '<svg/>')], { segment: 'logo', category: '' })
    savePalette(A.db, { name: 'Office neutrals', colors: ['#ffffff', '#000000'] })
    const logo = A.db.prepare("SELECT id FROM assets WHERE name='Logo'").get() as { id: string }
    saveBrandKit(A.db, { ...defaultBrandKit(), logoAssetId: logo.id, officeName: 'RDS' })
    const file = path.join(tmpDir(), 'office.rdslib')
    expect((await exportLibrary(A.db, A.paths, file, '0.1.0')).assets).toBe(3)
    const zip = await openZip(file); expect(zip.names).toContain('library.json'); zip.close()
    importProcessed(Bpc.db, Bpc.paths, [img('a-copy.png', 'a.png')], { segment: 'decor', category: 'vase' })
    const r = await importLibrary(Bpc.db, Bpc.paths, file)
    expect(r).toEqual({ added: 2, duplicates: 1, palettes: 1, brandKit: true })
    expect(countAssets(Bpc.db)).toBe(3)
    expect(getBrandKit(Bpc.db)).toMatchObject({ officeName: 'RDS', logoAssetId: logo.id })
    expect(getAsset(Bpc.db, logo.id)).toBeTruthy()
    expect(listPalettes(Bpc.db).map((p) => p.name)).toContain('Office neutrals')
    // second import: everything is a duplicate, brand kit untouched
    expect(await importLibrary(Bpc.db, Bpc.paths, file)).toEqual({ added: 0, duplicates: 3, palettes: 0, brandKit: false })
    const bad = path.join(tmpDir(), 'x.rdslib'); await writeZip(bad, [{ name: 'manifest.json', data: '{"format":"rdsmood","version":1}' }, { name: 'library.json', data: '{}' }])
    await expect(importLibrary(Bpc.db, Bpc.paths, bad)).rejects.toThrow(/not an RDS library/)
  })
})
