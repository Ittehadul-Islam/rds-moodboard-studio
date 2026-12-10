import fs from 'node:fs'
import { pipeline } from 'node:stream/promises'
import path from 'node:path'
import yazl from 'yazl'
import yauzl from 'yauzl'

export type ZipEntryIn = { name: string; data: Buffer | string } | { name: string; file: string }

/** Stream entries into a zip file (written to `<out>.part`, then renamed). Missing source files are skipped and reported. */
export async function writeZip(out: string, entries: ZipEntryIn[]): Promise<{ missing: string[] }> {
  const zip = new yazl.ZipFile()
  const missing: string[] = []
  for (const e of entries) {
    if ('file' in e) {
      if (fs.existsSync(e.file)) zip.addFile(e.file, e.name, { compress: !/\.(jpe?g|png|webp)$/i.test(e.name) })
      else missing.push(e.name)
    } else zip.addBuffer(Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, 'utf8'), e.name)
  }
  const tmp = `${out}.part`
  await new Promise<void>((resolve, reject) => {
    const ws = fs.createWriteStream(tmp)
    zip.outputStream.pipe(ws).on('close', resolve).on('error', reject)
    zip.outputStream.on('error', reject)
    zip.end()
  })
  await fs.promises.rename(tmp, out)
  return { missing }
}

export interface ZipReader { names: string[]; has: (n: string) => boolean; read: (n: string) => Promise<Buffer>; readJson: <T>(n: string) => Promise<T>; extract: (n: string, dest: string) => Promise<void>; close: () => void }

export const ZIP_MAX_ENTRY = 256 * 1024 * 1024 // a library image is ≤ 200 MB
export const ZIP_MAX_TOTAL = 8 * 1024 * 1024 * 1024
export const ZIP_MAX_ENTRIES = 50_000

/**
 * Random-access reader; only entries we ask for are inflated. Declared sizes are capped (yauzl verifies the real
 * inflated size matches the declared one), so a zip bomb is refused before anything is written.
 */
export async function openZip(file: string, limits = { entry: ZIP_MAX_ENTRY, total: ZIP_MAX_TOTAL, count: ZIP_MAX_ENTRIES }): Promise<ZipReader> {
  const zf = await new Promise<yauzl.ZipFile>((res, rej) => yauzl.open(file, { lazyEntries: true, autoClose: false }, (err, z) => (err || !z ? rej(err ?? new Error('Not a zip file')) : res(z))))
  const entries = new Map<string, yauzl.Entry>()
  await new Promise<void>((resolve, reject) => {
    let total = 0
    zf.on('entry', (e: yauzl.Entry) => {
      total += e.uncompressedSize
      if (e.uncompressedSize > limits.entry || total > limits.total || entries.size >= limits.count) { zf.close(); reject(new Error('This archive is too large or damaged.')); return }
      entries.set(e.fileName, e); zf.readEntry()
    })
    zf.on('end', resolve); zf.on('error', reject)
    zf.readEntry()
  })
  const stream = (n: string): Promise<NodeJS.ReadableStream> => {
    const e = entries.get(n)
    if (!e) return Promise.reject(new Error(`Missing ${n} in archive`))
    return new Promise((res, rej) => zf.openReadStream(e, (err, s) => (err || !s ? rej(err ?? new Error('read error')) : res(s))))
  }
  const read = async (n: string): Promise<Buffer> => {
    const s = await stream(n)
    const chunks: Buffer[] = []
    for await (const c of s) chunks.push(c as Buffer)
    return Buffer.concat(chunks)
  }
  return {
    names: [...entries.keys()],
    has: (n) => entries.has(n),
    read,
    readJson: async <T>(n: string) => JSON.parse((await read(n)).toString('utf8')) as T,
    extract: async (n, dest) => {
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      const s = await stream(n)
      // pipeline propagates read errors too (bad inflate data, size mismatch, truncated file) and closes both ends
      try { await pipeline(s, fs.createWriteStream(dest)) } catch (e) { fs.rmSync(dest, { force: true }); throw e }
    },
    close: () => zf.close()
  }
}

/** Only plain relative paths inside our own folders are accepted from an archive (no "..", no absolute paths). */
export function safeRel(rel: string): string {
  const norm = rel.replace(/\\/g, '/')
  if (!norm || norm.startsWith('/') || /^[a-z]:/i.test(norm) || norm.split('/').some((p) => p === '..' || p === '')) throw new Error(`Unsafe path in archive: ${rel}`)
  return norm
}
