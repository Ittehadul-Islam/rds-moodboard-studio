import { beforeEach, describe, expect, it } from 'vitest'
import path from 'node:path'
import type { DB } from '@main/db/connection'
import { openDatabase } from '@main/db/connection'
import { ensureDataFolder, type DataPaths } from '@main/storage/dataFolder'
import * as I from '@main/db/repos/imports'
import { deleteAsset, importProcessed, sha256 } from '@main/library/store'
import type { ProcessedImage } from '@shared/library'
import { LIBRARY, categoryLabel, customSegments, exportFolder } from '@shared/taxonomy'
import { tmpDir } from '../helpers/db'

let db: DB, paths: DataPaths
beforeEach(() => { paths = ensureDataFolder(tmpDir()); db = openDatabase(paths.db); I.syncCustomSegments(db) })

function img(name: string, content = name): ProcessedImage {
  const bytes = new TextEncoder().encode(content)
  return { bytes, fileName: name, ext: path.extname(name), sha256: sha256(bytes), width: 400, height: 300, mime: 'image/png', thumb: new Uint8Array([1]), preview: new Uint8Array([2]), color: '#aabbcc' }
}

describe('import batches', () => {
  it('groups an import into one batch that can be listed and removed in one go', () => {
    const a = importProcessed(db, paths, [img('a.png'), img('b.png')], { segment: 'furniture', category: 'sofa' }, { batch: { id: 'b1', label: 'Sofas folder' } })
    importProcessed(db, paths, [img('c.png')], { segment: 'decor', category: 'vase' }, { batch: { id: 'b2', label: 'c.png' } })
    importProcessed(db, paths, [img('d.png')], { segment: 'decor', category: 'vase' })
    const list = I.listBatches(db)
    expect(list.map((b) => [b.id, b.label, b.count]).sort()).toEqual([['b1', 'Sofas folder', 2], ['b2', 'c.png', 1]])
    expect(I.batchAssetIds(db, 'b1').sort()).toEqual(a.created.map((x) => x.id).sort())
    expect(I.boardsUsing(db, I.batchAssetIds(db, 'b1'))).toBe(0)
    expect(I.boardsUsing(db, [])).toBe(0)
    for (const id of I.batchAssetIds(db, 'b1')) expect(deleteAsset(db, paths, id)).toBe(true)
    expect(I.listBatches(db).map((b) => b.id)).toEqual(['b2']) // an emptied batch drops out of the list
  })
})

describe('custom segments', () => {
  it('creates, de-duplicates, renames, merges and deletes; the taxonomy follows', () => {
    const s = I.createCustomSegment(db, '  Sanitary   Ware ')
    expect(s).toEqual({ key: 'sanitary-ware', name: 'Sanitary Ware' })
    expect(I.createCustomSegment(db, 'sanitary ware')).toEqual(s)
    expect(() => I.createCustomSegment(db, '   ')).toThrow(/name/)
    expect(customSegments().map((c) => c.key)).toEqual(['sanitary-ware'])
    expect(LIBRARY.find((x) => x.segment === 'custom')!.categories.map((c) => c.label)).toEqual(['Sanitary Ware'])
    I.renameCustomSegment(db, s.key, 'Bath Fittings')
    expect(categoryLabel('custom', s.key)).toBe('Bath Fittings')
    expect(exportFolder('custom', s.key)).toEqual(['Bath Fittings'])
    expect(() => I.renameCustomSegment(db, s.key, '')).toThrow()
    expect(I.mergeCustomSegments(db, [{ key: 'sanitary-ware', name: 'Other' }, { key: 'wallpaper', name: 'Wallpaper' }, { key: '../x', name: 'bad' }])).toBe(1)
    expect(I.listCustomSegments(db).map((c) => c.name)).toEqual(['Bath Fittings', 'Wallpaper'])
    // import into it; then the segment can't be deleted until it is empty
    expect(importProcessed(db, paths, [img('wc.png')], { segment: 'custom', category: 'nope' }).failed).toHaveLength(1)
    const r = importProcessed(db, paths, [img('wc.png')], { segment: 'custom', category: s.key })
    expect(r.created).toHaveLength(1)
    expect(() => I.deleteCustomSegment(db, s.key)).toThrow(/1 item/)
    deleteAsset(db, paths, r.created[0]!.id)
    I.deleteCustomSegment(db, s.key)
    expect(customSegments().map((c) => c.key)).toEqual(['wallpaper'])
  })
  it('keys never collide', () => {
    I.createCustomSegment(db, 'Wall paper')
    db.prepare("UPDATE custom_segments SET name='Old'").run()
    expect(I.createCustomSegment(db, 'Wall-paper').key).toBe('wall-paper-2')
  })
})
