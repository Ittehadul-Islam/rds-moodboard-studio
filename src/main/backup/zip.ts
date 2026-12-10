import fs from 'node:fs'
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

/** Random-access reader; only entries we ask for are inflated. */
export async function openZip(file: string): Promise<ZipReader> {
  const zf = await new Promise<yauzl.ZipFile>((res, rej) => yauzl.open(file, { lazyEntries: true, autoClose: false }, (err, z) => (err || !z ? rej(err ?? new Error('Not a zip file')) : res(z))))
  const entries = new Map<string, yauzl.Entry>()
  await new Promise<void>((resolve, reject) => {
    zf.on('entry', (e: yauzl.Entry) => { entries.set(e.fileName, e); zf.readEntry() })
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
      await new Promise<void>((res, rej) => { const ws = fs.createWriteStream(dest); s.pipe(ws).on('close', () => res()).on('error', rej) })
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
