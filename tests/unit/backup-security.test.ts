import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { openDatabase } from '@main/db/connection'
import { ensureDataFolder, resolveInside } from '@main/storage/dataFolder'
import { writeZip } from '@main/backup/zip'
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
  it('resolveInside rejects siblings and parents', () => {
    expect(resolveInside('/d/library', '../library-old/x.png')).toBeNull()
    expect(resolveInside('/d/library', '../../etc/passwd')).toBeNull()
    expect(resolveInside('/d/library', '')).toBeNull()
    expect(resolveInside('/d/library', 'furniture/x.png')).toBe(path.resolve('/d/library/furniture/x.png'))
  })
})
