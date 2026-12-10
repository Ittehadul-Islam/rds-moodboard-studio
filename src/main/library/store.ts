import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import type { DB } from '../db/connection'
import { SEGMENTS } from '@shared/scene'
import type { Asset, FolderScanRow, ImportResult, ImportTarget, ProcessedImage } from '@shared/library'
import { isImageFile, mapPath, nameFromFile } from '@shared/folderMapper'
import { resolveInside, type DataPaths } from '../storage/dataFolder'
import { newId, nowIso } from '../db/util'
import { deleteAssetRow, findBySha, getAsset, insertAsset, updateAsset } from '../db/repos/assets'

export const MAX_FILE_BYTES = 200 * 1024 * 1024
export const MAX_DIMENSION = 30_000
const EXT_MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' }

export function sha256(buf: Uint8Array): string { return createHash('sha256').update(buf).digest('hex') }

/** Read an image from disk for renderer-side processing, with validation (type, size). */
export function readImageFile(p: string): { bytes: Uint8Array; fileName: string; ext: string; mime: string } {
  const ext = path.extname(p).toLowerCase()
  if (!EXT_MIME[ext]) throw new Error(`Unsupported file type “${ext || 'none'}”. Use PNG, JPG, WEBP or SVG.`)
  const st = fs.statSync(p)
  if (!st.isFile()) throw new Error('Not a file')
  if (st.size === 0) throw new Error('File is empty')
  if (st.size > MAX_FILE_BYTES) throw new Error(`File is too large (${Math.round(st.size / 1048576)} MB, max 200 MB)`)
  return { bytes: new Uint8Array(fs.readFileSync(p)), fileName: path.basename(p), ext, mime: EXT_MIME[ext]! }
}

function validate(p: ProcessedImage): void {
  const ext = p.ext.toLowerCase()
  if (!EXT_MIME[ext]) throw new Error(`Unsupported file type “${ext}”`)
  if (!(p.width > 0 && p.height > 0)) throw new Error('Image could not be decoded (corrupt or unsupported)')
  if (p.width > MAX_DIMENSION || p.height > MAX_DIMENSION) throw new Error(`Image is too large (${p.width}×${p.height}px, max ${MAX_DIMENSION}px)`)
  if (!/^[0-9a-f]{64}$/.test(p.sha256)) throw new Error('Invalid hash')
}

function writeRenditions(paths: DataPaths, id: string, segment: string, p: ProcessedImage): { fileRel: string; thumbRel: string; previewRel: string } {
  // arguments come from the renderer: never let them shape a path or read a non-image file
  if (!(SEGMENTS as readonly string[]).includes(segment)) throw new Error(`Unknown library segment “${segment}”`)
  const ext = p.ext.toLowerCase() === '.jpeg' ? '.jpg' : p.ext.toLowerCase()
  if (!EXT_MIME[ext]) throw new Error(`Unsupported file type “${ext}”`)
  if (p.sourcePath && (!EXT_MIME[path.extname(p.sourcePath).toLowerCase()] || !path.isAbsolute(p.sourcePath))) throw new Error('Only image files can be imported')
  const fileRel = `${segment}/${id}${ext}`
  fs.mkdirSync(path.join(paths.library, segment), { recursive: true })
  const dest = path.join(paths.library, fileRel)
  if (p.bytes) fs.writeFileSync(dest, p.bytes)
  else if (p.sourcePath) {
    if (fs.statSync(p.sourcePath).size > MAX_FILE_BYTES) throw new Error('File is too large (max 200 MB)')
    const src = fs.readFileSync(p.sourcePath)
    if (sha256(src) !== p.sha256) throw new Error('File changed while importing')
    fs.writeFileSync(dest, src)
  } else throw new Error('No image data')
  let thumbRel = `${id}.webp`, previewRel = ''
  if (p.thumb) fs.writeFileSync(path.join(paths.thumbs, thumbRel), p.thumb)
  else { thumbRel = `${id}${ext}`; fs.copyFileSync(dest, path.join(paths.thumbs, thumbRel)) } // SVG: the vector itself is the thumbnail
  if (p.preview) { previewRel = `${id}-p.webp`; fs.writeFileSync(path.join(paths.thumbs, previewRel), p.preview) }
  return { fileRel, thumbRel, previewRel }
}

function removeFiles(paths: DataPaths, a: Pick<Asset, 'fileRel' | 'thumbRel' | 'previewRel'>): void {
  // never delete outside the library/thumbs folders, whatever the DB row says
  for (const f of [resolveInside(paths.library, a.fileRel), resolveInside(paths.thumbs, a.thumbRel), a.previewRel ? resolveInside(paths.thumbs, a.previewRel) : null]) if (f) fs.rmSync(f, { force: true })
}

export function importProcessed(db: DB, paths: DataPaths, items: ProcessedImage[], target: ImportTarget, opts: { allowDuplicates?: boolean } = {}): ImportResult {
  const res: ImportResult = { created: [], duplicates: [], failed: [] }
  for (const p of items) {
    try {
      validate(p)
      const existing = findBySha(db, p.sha256)
      if (existing && !opts.allowDuplicates) { res.duplicates.push({ fileName: p.fileName, existing }); continue }
      const id = newId()
      const r = writeRenditions(paths, id, target.segment, p)
      const now = nowIso()
      const a: Asset = {
        id, segment: target.segment, category: target.category, subcategory: target.subcategory ?? '', style: target.style ?? '',
        name: (items.length === 1 && target.name) || nameFromFile(p.fileName), code: '', supplier: '', color: p.color || '', finish: target.attrs?.finish ?? '',
        size: target.attrs?.size ?? '', tags: [], price: null, ...r, attrs: { ...(target.attrs ?? {}) }, sha256: existing ? null : p.sha256,
        width: p.width, height: p.height, mime: p.mime || EXT_MIME[p.ext.toLowerCase()]!, isPlaceholder: false, favorite: false, hidden: false,
        lastUsedAt: null, createdAt: now, updatedAt: now
      }
      res.created.push(insertAsset(db, a))
    } catch (e) {
      res.failed.push({ fileName: p.fileName, error: (e as Error).message })
    }
  }
  return res
}

/** Swap the image of an existing asset; every board using it picks up the new file (URL is versioned by updatedAt). */
export function replaceImage(db: DB, paths: DataPaths, id: string, p: ProcessedImage): Asset {
  validate(p)
  const cur = getAsset(db, id)
  if (!cur) throw new Error(`Asset ${id} not found`)
  const dup = findBySha(db, p.sha256)
  removeFiles(paths, cur)
  const r = writeRenditions(paths, id, cur.segment, p)
  return updateAsset(db, id, { ...r, sha256: dup && dup.id !== id ? null : p.sha256, width: p.width, height: p.height, mime: p.mime, color: p.color || cur.color })
}

export function deleteAsset(db: DB, paths: DataPaths, id: string): boolean {
  const a = deleteAssetRow(db, id)
  if (!a) return false
  removeFiles(paths, a)
  return true
}

/** Walk a folder tree for images and propose a category for each (user can fix before import). */
export function scanFolder(root: string, limit = 10_000): { rows: FolderScanRow[]; truncated: boolean } {
  const rows: FolderScanRow[] = []
  const rootName = path.basename(root)
  const walk = (dir: string, depth: number): void => {
    if (depth > 10 || rows.length >= limit) return
    let entries: fs.Dirent[]
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const e of entries) {
      if (rows.length >= limit) return
      if (e.name.startsWith('.')) continue
      const abs = path.join(dir, e.name)
      if (e.isDirectory()) walk(abs, depth + 1)
      else if (e.isFile() && isImageFile(e.name)) {
        const rel = path.relative(root, abs).split(path.sep).join('/')
        // include the root folder's own name so "Furniture" picked directly still maps
        let mapping = mapPath(rel)
        if (mapping.confidence === 0 || (mapping.confidence === 1 && !rel.includes('/'))) { const m2 = mapPath(`${rootName}/${rel}`); if (m2.confidence > mapping.confidence) mapping = m2 }
        rows.push({ relPath: rel, absPath: abs, size: fs.statSync(abs).size, mapping })
      }
    }
  }
  walk(root, 0)
  return { rows, truncated: rows.length >= limit }
}

export function placeholderAsset(id: string, target: ImportTarget & { name: string }, svg: string, paths: DataPaths, attrs: Record<string, string> = {}): Asset {
  const fileRel = `${target.segment}/${id}.svg`
  fs.mkdirSync(path.join(paths.library, target.segment), { recursive: true })
  fs.writeFileSync(path.join(paths.library, fileRel), svg)
  fs.writeFileSync(path.join(paths.thumbs, `${id}.svg`), svg)
  const now = nowIso()
  return {
    id, segment: target.segment, category: target.category, subcategory: target.subcategory ?? '', style: target.style ?? '', name: target.name, code: '', supplier: '',
    color: attrs.color ?? '', finish: attrs.finish ?? '', size: attrs.size ?? '', tags: ['placeholder'], price: null, fileRel, thumbRel: `${id}.svg`, previewRel: '',
    attrs, sha256: null, width: 800, height: 800, mime: 'image/svg+xml', isPlaceholder: true, favorite: false, hidden: false, lastUsedAt: null, createdAt: now, updatedAt: now
  }
}
