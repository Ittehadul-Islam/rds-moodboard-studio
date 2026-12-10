import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { openDatabase } from '@main/db/connection'
import { ensureDataFolder, resolveInside } from '@main/storage/dataFolder'
import { openZip, writeZip } from '@main/backup/zip'
import { importProject } from '@main/backup/rdsmood'
import { importLibrary } from '@main/backup/rdslib'
import { deleteAsset } from '@main/library/store'
import { listAssets } from '@main/db/repos/assets'
import { tmpDir } from '../helpers/db'

const mk = () => { const root = tmpDir(); const paths = ensureDataFolder(path.join(root, 'data')); return { root, paths, db: openDatabase(paths.db) } }
const asset = (id: string, over: Record<string, unknown> = {}) => ({ id, segment: 'furniture', category: 'sofa', subcategory: '', style: '', name: 'x', code: '', supplier: '', color: '', finish: '', size: '', tags: [], price: null,
  fileRel: 'furniture/a.png', thumbRel: 'a.png', previewRel: '', attrs: {}, sha256: null, width: 1, height: 1, mime: 'image/png', isPlaceholder: false, favorite: false, hidden: false, lastUsedAt: null, createdAt: 'x', updatedAt: 'x', ...over })
const proj = (assets: unknown[], extra: Record<string, unknown> = {}) => JSON.stringify({ project: { id: 'p1', name: 'P', created_at: 'x', updated_at: 'x', ...extra }, spaces: [], boards: [], versions: [], assets })
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))

describe('backup import security', () => {
  it('a crafted asset id cannot write outside the data folder', async () => {
    const { root, paths, db } = mk()
    const z = path.join(root, 'evil.rdsmood')
    await writeZip(z, [
      { name: 'manifest.json', data: JSON.stringify({ format: 'rdsmood', version: 1 }) },
      { name: 'project.json', data: proj([asset('../../../PWNED')]) },
      { name: 'files/library/furniture/a.png', data: 'x' },
      { name: 'files/thumbs/a.png', data: 'x' }
    ])
    await importProject(db, paths, z)
    expect(walk(root).filter((f) => f.includes('PWNED'))).toEqual([])
    const a = listAssets(db, { search: 'x' }).items.find((i) => !i.isPlaceholder)!
    expect(a.id).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(resolveInside(paths.library, a.fileRel)).toBeTruthy()
  })
  it('non-image file types in an archive are refused', async () => {
    const { root, paths, db } = mk()
    const z = path.join(root, 'evil.rdslib')
    await writeZip(z, [
      { name: 'manifest.json', data: JSON.stringify({ format: 'rdslib', version: 1 }) },
      { name: 'library.json', data: JSON.stringify({ assets: [asset('abc', { fileRel: 'furniture/a.bat', thumbRel: 'a.bat' })], palettes: [], brandKit: null }) },
      { name: 'files/library/furniture/a.bat', data: 'echo' }
    ])
    await expect(importLibrary(db, paths, z)).rejects.toThrow(/Unsupported file type/)
    expect(walk(root).filter((f) => f.endsWith('.bat'))).toEqual([])
  })
  it('deleting an asset whose stored path escapes the folder deletes nothing outside', () => {
    const { root, paths, db } = mk()
    const victim = path.join(root, 'victim.txt'); fs.writeFileSync(victim, 'important')
    db.prepare(`INSERT INTO assets (id, segment, category, subcategory, style, name, file_rel, thumb_rel, preview_rel, created_at, updated_at) VALUES ('v','furniture','sofa','','','v','../../victim.txt','../victim.txt','', 'x','x')`).run()
    deleteAsset(db, paths, 'v')
    expect(fs.existsSync(victim)).toBe(true)
  })
  it('unknown columns in project.json are ignored, never put into SQL', async () => {
    const { root, paths, db } = mk()
    const z = path.join(root, 'cols.rdsmood')
    await writeZip(z, [
      { name: 'manifest.json', data: JSON.stringify({ format: 'rdsmood', version: 1 }) },
      { name: 'project.json', data: proj([], { 'name) VALUES (1); --': 'x', bogus: 1 }) }
    ])
    const r = await importProject(db, paths, z)
    expect(r.name).toBe('P')
  })
  it('one bad row refuses the whole archive: nothing is added', async () => {
    const { root, paths, db } = mk()
    const before = listAssets(db, {}).total
    const z = path.join(root, 'mixed.rdsmood')
    await writeZip(z, [
      { name: 'manifest.json', data: JSON.stringify({ format: 'rdsmood', version: 1 }) },
      { name: 'project.json', data: proj([asset('good1'), asset('bad', { fileRel: 'furniture/x.exe', thumbRel: 'x.exe' })]) },
      { name: 'files/library/furniture/a.png', data: 'x' }
    ])
    await expect(importProject(db, paths, z)).rejects.toThrow()
    expect(listAssets(db, {}).total).toBe(before)
    expect(fs.readdirSync(path.join(paths.library))).not.toContain('furniture')
  })
  it('a malformed palette refuses the library before any asset is merged', async () => {
    const { root, paths, db } = mk()
    const before = listAssets(db, {}).total
    const z = path.join(root, 'pal.rdslib')
    await writeZip(z, [
      { name: 'manifest.json', data: JSON.stringify({ format: 'rdslib', version: 1 }) },
      { name: 'library.json', data: JSON.stringify({ assets: [asset('good2')], palettes: [{ nope: 1 }], brandKit: null }) },
      { name: 'files/library/furniture/a.png', data: 'x' }
    ])
    await expect(importLibrary(db, paths, z)).rejects.toThrow(/damaged/)
    expect(listAssets(db, {}).total).toBe(before)
  })
  it('Windows device names are never used as ids', async () => {
    const { root, paths, db } = mk()
    const z = path.join(root, 'nul.rdslib')
    await writeZip(z, [
      { name: 'manifest.json', data: JSON.stringify({ format: 'rdslib', version: 1 }) },
      { name: 'library.json', data: JSON.stringify({ assets: [asset('nul', { name: 'devname' })], palettes: [], brandKit: null }) },
      { name: 'files/library/furniture/a.png', data: 'x' }
    ])
    await importLibrary(db, paths, z)
    const a = listAssets(db, { search: 'devname' }).items[0]!
    expect(a.id.toLowerCase()).not.toBe('nul')
  })
  it('archives with oversized entries are refused before extraction (zip bomb)', async () => {
    const { root } = mk()
    const z = path.join(root, 'big.rdsmood')
    await writeZip(z, [{ name: 'manifest.json', data: 'x'.repeat(5000) }])
    await expect(openZip(z, { entry: 1000, total: 1e9, count: 10 })).rejects.toThrow(/too large/)
    await expect(openZip(z, { entry: 1e9, total: 1000, count: 10 })).rejects.toThrow(/too large/)
  })
  it('an entry larger than it claims (lying zip) fails cleanly: rejected, no partial file, no crash', async () => {
    const { root } = mk()
    const z = path.join(root, 'lie.zip')
    await writeZip(z, [{ name: 'big.png', data: Buffer.alloc(1_000_000, 0) }])
    const buf = fs.readFileSync(z)
    buf.writeUInt32LE(100, buf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04])) + 22) // local header size
    buf.writeUInt32LE(100, buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])) + 24) // central directory size
    fs.writeFileSync(z, buf)
    const uncaught: unknown[] = []
    const h = (e: unknown): void => { uncaught.push(e) }
    process.on('uncaughtException', h)
    const zr = await openZip(z)
    const out = path.join(root, 'out.png')
    await expect(zr.extract('big.png', out)).rejects.toThrow()
    zr.close()
    process.off('uncaughtException', h)
    expect(uncaught).toEqual([])
    expect(fs.existsSync(out)).toBe(false)
  })
  it('resolveInside rejects siblings and parents', () => {
    expect(resolveInside('/d/library', '../library-old/x.png')).toBeNull()
    expect(resolveInside('/d/library', '../../etc/passwd')).toBeNull()
    expect(resolveInside('/d/library', '')).toBeNull()
    expect(resolveInside('/d/library', 'furniture/x.png')).toBe(path.resolve('/d/library/furniture/x.png'))
  })
})
