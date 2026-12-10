import fs from 'node:fs'
import path from 'node:path'

/** Crash-recovery journal: renderer posts unsaved scene here (fast, atomic) before the DB write. */
export interface Journal { boardId: string; sceneJson: string; at: string }

const file = (dir: string, boardId: string): string => path.join(dir, `${boardId.replace(/[^\w-]/g, '_')}.json`)

export function writeJournal(dir: string, j: Journal): void {
  fs.mkdirSync(dir, { recursive: true })
  const f = file(dir, j.boardId)
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(j))
  fs.renameSync(`${f}.tmp`, f)
}

export function clearJournal(dir: string, boardId: string): void {
  fs.rmSync(file(dir, boardId), { force: true })
}

export function readJournal(dir: string, boardId: string): Journal | null {
  try { return JSON.parse(fs.readFileSync(file(dir, boardId), 'utf8')) as Journal } catch { return null }
}

/** Journals newer than the DB copy = unsaved work from a crash. */
export function pendingRecoveries(dir: string, dbUpdatedAt: (boardId: string) => string | null): Journal[] {
  if (!fs.existsSync(dir)) return []
  const out: Journal[] = []
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as Journal
      const dbAt = dbUpdatedAt(j.boardId)
      if (dbAt === null) { fs.rmSync(path.join(dir, f), { force: true }); continue }
      if (j.at > dbAt) out.push(j)
      else fs.rmSync(path.join(dir, f), { force: true })
    } catch { fs.rmSync(path.join(dir, f), { force: true }) }
  }
  return out
}
