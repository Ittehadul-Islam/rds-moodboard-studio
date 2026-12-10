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
import * as assets from '../db/repos/assets'
import * as palettes from '../db/repos/palettes'
import * as brand from '../db/repos/brand'
import * as imports from '../db/repos/imports'
import { deleteAsset, importProcessed, readImageFile, replaceImage, scanFolder } from '../library/store'
import fs from 'node:fs'
import path from 'node:path'
import { isImageFile } from '@shared/folderMapper'

/** Renderer input checks for the library channels: plain strings, bounded. */
const str = (v: unknown, max = 200): string => { if (typeof v !== 'string' || v.length > max) throw new Error('Invalid input'); return v }
const strs = (v: unknown): string[] => { if (!Array.isArray(v) || v.length > 100_000) throw new Error('Invalid input'); return v.map((x) => str(x, 120)) }

type Handlers = { [C in Channel]?: (...args: Parameters<IpcContract[C]>) => ReturnType<IpcContract[C]> }

const WRITE_PREFIXES = ['projects:create', 'projects:update', 'projects:duplicate', 'projects:archive', 'spaces:create', 'spaces:update',
  'boards:create', 'boards:save', 'boards:duplicate', 'boards:recover', 'versions:create', 'versions:restore', 'trash:',
  'assets:import', 'assets:update', 'assets:replace', 'assets:delete', 'customSegments:create', 'customSegments:rename', 'customSegments:delete', 'assets:markUsed', 'palettes:save', 'palettes:delete', 'brand:save', 'backup:importProject', 'library:importLib']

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
    'boards:create': (input) => boards.createBoard(db(), input.sceneJson ? input : { ...input, sceneJson: JSON.stringify(brand.initialScene(db(), input)) }),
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
    'versions:create': (bid, label, opts) => boards.createVersion(db(), bid, label, opts),
    'versions:restore': (vid) => boards.restoreVersion(db(), vid),

    'trash:list': () => trash.listTrash(db()),
    'trash:move': (k, id) => trash.moveToTrash(db(), k, id),
    'trash:restore': (k, id) => trash.restoreFromTrash(db(), k, id),
    'trash:deleteForever': (k, id) => trash.deleteForever(db(), k, id),

    'history:list': (limit) => listHistory(db(), limit),

    'assets:list': (q) => assets.listAssets(db(), q),
    'assets:getMany': (ids) => assets.getAssets(db(), ids),
    'assets:readFile': (p) => readImageFile(p),
    'assets:import': (items, target, opts) => importProcessed(db(), ctx.paths, items, target, opts),
    'assets:batches': () => imports.listBatches(db()),
    'assets:batchUsage': (id) => { const ids = imports.batchAssetIds(db(), str(id)); return { count: ids.length, boards: imports.boardsUsing(db(), ids), ids } },
    'assets:deleteBatch': (id) => imports.batchAssetIds(db(), str(id)).filter((a) => deleteAsset(db(), ctx.paths, a)).length,
    'assets:usageCount': (ids) => imports.boardsUsing(db(), strs(ids)),
    'assets:deleteMany': (ids) => strs(ids).filter((a) => deleteAsset(db(), ctx.paths, a)).length,
    'customSegments:list': () => imports.listCustomSegments(db()),
    'customSegments:create': (name) => imports.createCustomSegment(db(), str(name)),
    'customSegments:rename': (key, name) => imports.renameCustomSegment(db(), str(key), str(name)),
    'customSegments:delete': (key) => imports.deleteCustomSegment(db(), str(key)),
    'assets:update': (id, patch) => assets.updateAsset(db(), id, patch),
    'assets:replace': (id, item) => replaceImage(db(), ctx.paths, id, item),
    'assets:delete': (id) => deleteAsset(db(), ctx.paths, id),
    'assets:usage': (id) => assets.assetUsage(db(), id),
    'assets:markUsed': (ids) => assets.markUsed(db(), ids),
    'assets:scanFolder': (root) => scanFolder(root),
    'assets:counts': (seg) => assets.categoryCounts(db(), seg),
    /** Image files directly inside a folder (used when a folder is dropped from Explorer). */
    'assets:listDir': (dir) => { try { return fs.readdirSync(dir).filter(isImageFile).map((f) => path.join(dir, f)) } catch { return [] } },

    'palettes:list': () => palettes.listPalettes(db()),
    'palettes:save': (p) => palettes.savePalette(db(), p),
    'palettes:delete': (id) => palettes.deletePalette(db(), id),
    'brand:get': () => brand.getBrandKit(db()),
    'brand:save': (kit) => brand.saveBrandKit(db(), kit)
  }
}
