import { beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import type { DB } from '@main/db/connection'
import { openDatabase } from '@main/db/connection'
import { ensureDataFolder, type DataPaths } from '@main/storage/dataFolder'
import * as A from '@main/db/repos/assets'
import { deleteAsset, importProcessed, readImageFile, replaceImage, scanFolder, sha256 } from '@main/library/store'
import { placeholderId, seedPlaceholders } from '@main/library/seed'
import { buildPlaceholderCatalog } from '@shared/placeholders'
import { deletePalette, listPalettes, savePalette } from '@main/db/repos/palettes'
import * as P from '@main/db/repos/projects'
import * as S from '@main/db/repos/spaces'
import * as B from '@main/db/repos/boards'
import type { ProcessedImage } from '@shared/library'
import { assetUrl, previewUrl, thumbUrl } from '@shared/library'
import { emptyScene } from '@shared/scene'
import { makeImage } from '@shared/elements'
import { tmpDir } from '../helpers/db'

let db: DB, paths: DataPaths
beforeEach(() => { paths = ensureDataFolder(tmpDir()); db = openDatabase(paths.db) })

function img(name: string, content = name, over: Partial<ProcessedImage> = {}): ProcessedImage {
  const bytes = new TextEncoder().encode(content)
  return { bytes, fileName: name, ext: path.extname(name), sha256: sha256(bytes), width: 400, height: 300, mime: 'image/png', thumb: new Uint8Array([1]), preview: new Uint8Array([2]), color: '#aabbcc', ...over }
}

describe('library import', () => {
  it('refuses renderer-supplied segments that escape the library and non-image source files', () => {
    const r = importProcessed(db, paths, [img('a.png')], { segment: '../../ESCAPED' as never, category: 'x' })
    expect(r.created).toHaveLength(0)
    expect(r.failed[0]!.error).toMatch(/Unknown library segment/)
    expect(fs.existsSync(path.join(paths.root, '..', 'ESCAPED'))).toBe(false)
  })
  it('imports, writes renditions, dedupes by hash, reports failures', () => {
    const r = importProcessed(db, paths, [img('sofa_modern.png'), img('b.jpg', 'B'), img('dup.png', 'sofa_modern.png'), img('bad.gif'), img('zero.png', 'z', { width: 0 }), img('huge.png', 'h', { width: 40000 })],
      { segment: 'furniture', category: 'sofa', style: 'Modern' })
    expect(r.created.map((a) => a.name)).toEqual(['Sofa Modern', 'B'])
    expect(r.duplicates).toHaveLength(1)
    expect(r.failed.map((f) => f.fileName)).toEqual(['bad.gif', 'zero.png', 'huge.png'])
    const a = r.created[0]!
    expect(fs.existsSync(path.join(paths.library, a.fileRel))).toBe(true)
    expect(fs.existsSync(path.join(paths.thumbs, a.thumbRel))).toBe(true)
    expect(a.previewRel).toMatch(/-p\.webp$/)
    expect(r.created[1]!.fileRel.endsWith('.jpg')).toBe(true)
    const again = importProcessed(db, paths, [img('dup.png', 'sofa_modern.png')], { segment: 'decor', category: 'vase' }, { allowDuplicates: true })
    expect(again.created[0]!.sha256).toBeNull()
    expect(assetUrl(a)).toContain('rds-asset://lib/furniture/'); expect(thumbUrl(a)).toContain('rds-asset://thumb/'); expect(previewUrl(a)).toContain('-p.webp')
  })

  it('verifies the hash of the bytes; single-name override; svg without thumb', () => {
    const src = path.join(tmpDir(), 'x.svg'); fs.writeFileSync(src, '<svg/>')
    const bytes = fs.readFileSync(src)
    const r = importProcessed(db, paths, [{ bytes: new Uint8Array(bytes), fileName: 'x.svg', ext: '.svg', sha256: sha256(bytes), width: 10, height: 10, mime: 'image/svg+xml', thumb: null, preview: null, color: '' }],
      { segment: 'logo', category: 'logo', name: 'Office Logo' })
    expect(r.created[0]).toMatchObject({ name: 'Office Logo', thumbRel: expect.stringMatching(/\.svg$/) })
    const bad = importProcessed(db, paths, [{ bytes: new Uint8Array(bytes), fileName: 'x.svg', ext: '.svg', sha256: 'f'.repeat(64), width: 1, height: 1, mime: '', thumb: null, preview: null, color: '' }], { segment: 'logo', category: 'logo' })
    expect(bad.failed[0]!.error).toMatch(/changed/)
    const none = importProcessed(db, paths, [{ fileName: 'n.png', ext: '.png', sha256: 'a'.repeat(64), width: 1, height: 1, mime: '', thumb: null, preview: null, color: '' }], { segment: 'logo', category: 'logo' })
    expect(none.failed[0]!.error).toMatch(/No image data/)
  })

  it('readImageFile validates type, emptiness and size', () => {
    const d = tmpDir()
    fs.writeFileSync(path.join(d, 'a.png'), 'x'); fs.writeFileSync(path.join(d, 'e.png'), ''); fs.writeFileSync(path.join(d, 'a.txt'), 'x')
    expect(readImageFile(path.join(d, 'a.png')).mime).toBe('image/png')
    expect(() => readImageFile(path.join(d, 'e.png'))).toThrow(/empty/)
    expect(() => readImageFile(path.join(d, 'a.txt'))).toThrow(/Unsupported/)
    expect(() => readImageFile(d + '.png')).toThrow()
  })

  it('search, filters, favorites, recent, hidden, placeholders, counts, paging', () => {
    importProcessed(db, paths, [img('Calacatta Gold.jpg'), img('Nero Marquina.jpg')], { segment: 'materials', category: 'marble', subcategory: 'floor', attrs: { type: 'Calacatta' } })
    importProcessed(db, paths, [img('বেগুনি সোফা.png')], { segment: 'furniture', category: 'sofa', style: 'Luxury' })
    const all = A.listAssets(db).items
    expect(A.listAssets(db, { search: 'gol' }).items.map((a) => a.name)).toEqual(['Calacatta Gold'])
    expect(A.listAssets(db, { search: 'calac' }).total).toBe(2) // attrs are searchable too
    expect(A.listAssets(db, { search: 'সোফা' }).total).toBe(1)
    expect(A.listAssets(db, { search: '"*()' }).total).toBe(3) // syntax chars stripped → no filter
    expect(A.ftsQuery('  ')).toBeNull()
    expect(A.listAssets(db, { segment: 'materials', category: 'marble', subcategory: 'floor' }).total).toBe(2)
    expect(A.listAssets(db, { attrs: { type: 'Calacatta' } }).total).toBe(2)
    expect(A.listAssets(db, { style: 'Luxury' }).total).toBe(1)
    const fav = all[0]!
    A.updateAsset(db, fav.id, { favorite: true, name: '  ', tags: ['warm'] })
    expect(A.getAsset(db, fav.id)!.name).toBe(fav.name)
    expect(A.listAssets(db, { favoritesOnly: true }).items[0]!.id).toBe(fav.id)
    expect(A.listAssets(db, { search: 'warm' }).total).toBe(1)
    A.markUsed(db, [all[1]!.id])
    expect(A.listAssets(db, { recentOnly: true }).items.map((a) => a.id)).toEqual([all[1]!.id])
    A.updateAsset(db, all[2]!.id, { hidden: true })
    expect(A.listAssets(db).total).toBe(2); expect(A.listAssets(db, { includeHidden: true }).total).toBe(3)
    expect(A.categoryCounts(db, 'materials')).toEqual({ marble: all[2]!.segment === 'materials' ? 1 : 2 })
    expect(A.listAssets(db, { limit: 1, offset: 1, includeHidden: true }).items).toHaveLength(1)
    expect(A.getAssets(db, [])).toEqual([])
    expect(() => A.updateAsset(db, 'nope', {})).toThrow()
  })

  it('replace image keeps id, updates boards via usage; delete warns via usage and removes files', () => {
    const [a] = importProcessed(db, paths, [img('chair.png')], { segment: 'furniture', category: 'accent-chair' }).created
    const p = P.createProject(db, { name: 'P' }); const s = S.createSpace(db, { projectId: p.id, name: 'L', roomType: 'Living' })
    const sc = emptyScene(); sc.elements.push(makeImage(a!.id, a!.name, 'furniture'))
    B.createBoard(db, { spaceId: s.id, name: 'Board', sceneJson: JSON.stringify(sc) })
    expect(A.assetUsage(db, a!.id)).toEqual([expect.objectContaining({ boardName: 'Board', projectName: 'P' })])
    const oldFile = path.join(paths.library, a!.fileRel)
    const r = replaceImage(db, paths, a!.id, img('chair2.jpg', 'new-bytes', { width: 900 }))
    expect(r.id).toBe(a!.id); expect(r.width).toBe(900); expect(r.fileRel.endsWith('.jpg')).toBe(true)
    expect(fs.existsSync(oldFile)).toBe(false)
    expect(() => replaceImage(db, paths, 'nope', img('q.png'))).toThrow()
    // a failed replace keeps the current image and leaves no partial files behind
    const before = fs.readdirSync(paths.thumbs).length
    expect(() => replaceImage(db, paths, a!.id, { ...img('bad.png', 'zz'), sha256: 'f'.repeat(64) })).toThrow(/changed/)
    expect(fs.existsSync(path.join(paths.library, r.fileRel))).toBe(true)
    expect(fs.existsSync(path.join(paths.thumbs, r.thumbRel))).toBe(true)
    expect(fs.readdirSync(paths.thumbs).length).toBe(before)
    expect(deleteAsset(db, paths, a!.id)).toBe(true)
    expect(fs.existsSync(path.join(paths.library, r.fileRel))).toBe(false)
    expect(A.assetUsage(db, a!.id)).toEqual([])
    expect(deleteAsset(db, paths, a!.id)).toBe(false)
  })

  it('scans a folder tree with auto-mapping, skipping non-images and hidden files', () => {
    const root = path.join(tmpDir(), 'Library')
    const files = ['Furniture/Sofa/Modern/a.png', 'Materials/Marble/Floor/b.jpg', 'Materials/Marble/Floor/notes.txt', '.hidden/x.png', 'Misc/c.webp']
    for (const f of files) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), 'x') }
    const { rows, truncated } = scanFolder(root)
    expect(truncated).toBe(false)
    expect(rows.map((r) => r.relPath)).toEqual(['Furniture/Sofa/Modern/a.png', 'Materials/Marble/Floor/b.jpg', 'Misc/c.webp'])
    expect(rows[0]!.mapping).toMatchObject({ segment: 'furniture', category: 'sofa', style: 'Modern' })
    expect(rows[2]!.mapping.confidence).toBe(0)
    // picking the "Furniture" folder itself still maps via the root name
    const sofaRoot = path.join(root, 'Furniture')
    expect(scanFolder(sofaRoot).rows[0]!.mapping).toMatchObject({ segment: 'furniture', category: 'sofa' })
    expect(scanFolder(root, 1).truncated).toBe(true)
    expect(scanFolder(path.join(root, 'missing')).rows).toEqual([])
  })
})

describe('placeholders', () => {
  it('catalog covers every category; seeding is idempotent and respects deletions', () => {
    const cat = buildPlaceholderCatalog()
    expect(new Set(cat.map((c) => c.key)).size).toBe(cat.length)
    for (const d of cat.slice(0, 200)) expect(d.render()).toMatch(/^<svg[^>]+viewBox/)
    const n = seedPlaceholders(db, paths)
    expect(n).toBe(cat.length)
    expect(A.countAssets(db, true)).toBe(cat.length)
    expect(seedPlaceholders(db, paths)).toBe(0)
    const id = placeholderId(cat[0]!.key)
    deleteAsset(db, paths, id)
    expect(seedPlaceholders(db, paths)).toBe(0)
    expect(A.getAsset(db, id)).toBeNull()
    expect(A.listAssets(db, { hidePlaceholders: true }).total).toBe(0)
  })
})

describe('palettes', () => {
  it('saves, validates and deletes palettes', () => {
    const p = savePalette(db, { name: ' Deco ', colors: ['#1f4d3a', 'nope', '#c9a35b'] })
    expect(p.colors).toEqual(['#1f4d3a', '#c9a35b']); expect(p.name).toBe('Deco')
    savePalette(db, { id: p.id, name: '', colors: ['#000000'] })
    expect(listPalettes(db)).toEqual([expect.objectContaining({ id: p.id, name: 'My palette', colors: ['#000000'] })])
    expect(() => savePalette(db, { name: 'x', colors: [] })).toThrow()
    deletePalette(db, p.id); expect(listPalettes(db)).toEqual([])
  })
})
