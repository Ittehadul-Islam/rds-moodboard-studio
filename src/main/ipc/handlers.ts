import type { AppContext } from '../context'
import type { Channel, IpcContract } from '@shared/ipc'
import * as projects from '../db/repos/projects'
import * as spaces from '../db/repos/spaces'
import * as boards from '../db/repos/boards'
import * as trash from '../db/repos/trash'
import { listHistory } from '../db/repos/history'
import { clearJournal, pendingRecoveries, readJournal, writeJournal } from '../storage/recovery'
import { writeConfig } from '../storage/dataFolder'
import { nowIso } from '../db/util'

type Handlers = { [C in Channel]?: (...args: Parameters<IpcContract[C]>) => ReturnType<IpcContract[C]> }

const WRITE_PREFIXES = ['projects:create', 'projects:update', 'projects:duplicate', 'projects:archive', 'spaces:create', 'spaces:update',
  'boards:create', 'boards:save', 'boards:duplicate', 'boards:recover', 'versions:create', 'versions:restore', 'trash:']

export function isWriteChannel(ch: string): boolean {
  return WRITE_PREFIXES.some((p) => ch.startsWith(p))
}

/** Pure (Electron-free) handlers. Electron-specific ones (dialogs, shell) are added in main/index.ts. */
export function createHandlers(ctx: AppContext): Handlers {
  const db = (): AppContext['db'] => ctx.db
  return {
    'app:info': () => ({
      version: ctx.version, dataDir: ctx.paths.root, readOnly: ctx.readOnly, lockHeldBy: ctx.lockHeldBy,
      onboardingDone: ctx.config.onboardingDone ?? false, theme: ctx.config.theme ?? 'system'
    }),
    'app:setTheme': (theme) => { ctx.config = { ...ctx.config, theme }; writeConfig(ctx.configFile, ctx.config) },
    'app:setOnboardingDone': (done) => { ctx.config = { ...ctx.config, onboardingDone: done }; writeConfig(ctx.configFile, ctx.config) },

    'projects:list': (f) => projects.listProjects(db(), f),
    'projects:clients': () => projects.listClients(db()),
    'projects:get': (id) => projects.getProject(db(), id),
    'projects:create': (input) => projects.createProject(db(), input),
    'projects:update': (id, patch) => projects.updateProject(db(), id, patch),
    'projects:duplicate': (id) => projects.duplicateProject(db(), id),
    'projects:archive': (id, archived) => projects.setProjectArchived(db(), id, archived),

    'spaces:list': (pid) => spaces.listSpaces(db(), pid),
    'spaces:create': (input) => spaces.createSpace(db(), input),
    'spaces:update': (id, patch) => spaces.updateSpace(db(), id, patch),

    'boards:list': (sid) => boards.listBoards(db(), sid),
    'boards:listProject': (pid) => boards.listProjectBoards(db(), pid),
    'boards:get': (id) => boards.getBoard(db(), id),
    'boards:create': (input) => boards.createBoard(db(), input),
    'boards:save': (id, patch) => {
      const meta = boards.saveBoard(db(), id, patch)
      if (patch.sceneJson !== undefined) clearJournal(ctx.paths.recovery, id)
      return meta
    },
    'boards:duplicate': (id) => boards.duplicateBoard(db(), id),
    'boards:journal': (boardId, sceneJson) => writeJournal(ctx.paths.recovery, { boardId, sceneJson, at: nowIso() }),
    'boards:recoveries': () => pendingRecoveries(ctx.paths.recovery, (id) => boards.getBoard(db(), id)?.updatedAt ?? null)
      .map((j) => ({ boardId: j.boardId, boardName: boards.getBoard(db(), j.boardId)?.name ?? 'Moodboard', at: j.at })),
    'boards:recover': (boardId, accept) => {
      const j = readJournal(ctx.paths.recovery, boardId)
      if (accept && j) {
        boards.createVersion(db(), boardId, 'Before crash recovery')
        boards.saveBoard(db(), boardId, { sceneJson: j.sceneJson })
      }
      clearJournal(ctx.paths.recovery, boardId)
    },

    'versions:list': (bid) => boards.listVersions(db(), bid),
    'versions:create': (bid, label) => boards.createVersion(db(), bid, label),
    'versions:restore': (vid) => boards.restoreVersion(db(), vid),

    'trash:list': () => trash.listTrash(db()),
    'trash:move': (k, id) => trash.moveToTrash(db(), k, id),
    'trash:restore': (k, id) => trash.restoreFromTrash(db(), k, id),
    'trash:deleteForever': (k, id) => trash.deleteForever(db(), k, id),

    'history:list': (limit) => listHistory(db(), limit)
  }
}
