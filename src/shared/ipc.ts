export interface ImportProjectResult { projectId: string; name: string; boards: number; assetsAdded: number; assetsReused: number; renamed: boolean }
export interface ImportLibraryResult { added: number; duplicates: number; palettes: number; brandKit: boolean }
import type { BrandKit } from './brand'
import type {
  Board, BoardInput, BoardMeta, BoardStatus, BoardVersion, HistoryEntry, Project, ProjectFilter, ProjectInput,
  ProjectSummary, Space, SpaceInput, TrashItem
} from './types'
import type { Orientation } from './units'
import type { Asset, AssetMetaPatch, AssetPage, AssetQuery, CustomSegment, FolderScanRow, ImportBatch, ImportResult, ImportTarget, ProcessedImage } from './library'
import type { Palette } from './palette'

export interface AssetUsage { boardId: string; boardName: string; projectName: string }

export interface AppInfo {
  version: string
  dataDir: string
  readOnly: boolean
  lockHeldBy: string | null
  onboardingDone: boolean
  theme: 'light' | 'dark' | 'system'
}

export interface RecoveryItem { boardId: string; boardName: string; at: string }

/**
 * Every renderer→main call. Key = IPC channel. Implemented in src/main/ipc, exposed by preload as window.rds.invoke.
 */
export interface IpcContract {
  'app:info': () => AppInfo
  'app:setTheme': (theme: 'light' | 'dark' | 'system') => void
  'app:setOnboardingDone': (done: boolean) => void
  'app:chooseDataFolder': (move: boolean) => AppInfo | null
  'app:openPath': (p: string) => void

  'projects:list': (f: ProjectFilter) => ProjectSummary[]
  'projects:clients': () => string[]
  'projects:get': (id: string) => Project | null
  'projects:create': (input: ProjectInput) => Project
  'projects:update': (id: string, patch: Partial<ProjectInput>) => Project
  'projects:duplicate': (id: string) => Project
  'projects:archive': (id: string, archived: boolean) => void

  'spaces:list': (projectId: string) => Space[]
  'spaces:create': (input: SpaceInput) => Space
  'spaces:update': (id: string, patch: Partial<Pick<Space, 'name' | 'roomType' | 'customType' | 'sort'>>) => Space

  'boards:list': (spaceId: string) => BoardMeta[]
  'boards:listProject': (projectId: string) => BoardMeta[]
  'boards:get': (id: string) => Board | null
  'boards:create': (input: BoardInput) => Board
  'boards:save': (id: string, patch: { sceneJson?: string; thumb?: string | null; name?: string; status?: BoardStatus; orientation?: Orientation; theme?: string }) => BoardMeta
  'boards:duplicate': (id: string) => Board
  'boards:journal': (boardId: string, sceneJson: string) => void
  'boards:recoveries': () => RecoveryItem[]
  'boards:recover': (boardId: string, accept: boolean) => void

  'versions:list': (boardId: string) => BoardVersion[]
  'versions:create': (boardId: string, label: string, opts?: { skipIfSame?: boolean }) => BoardVersion
  'versions:restore': (versionId: string) => Board

  'trash:list': () => TrashItem[]
  'trash:move': (kind: TrashItem['entityType'], id: string) => void
  'trash:restore': (kind: TrashItem['entityType'], id: string) => void
  'trash:deleteForever': (kind: TrashItem['entityType'], id: string) => void

  'history:list': (limit: number) => HistoryEntry[]

  'assets:list': (q: AssetQuery) => AssetPage
  'assets:getMany': (ids: string[]) => Asset[]
  'assets:readFile': (absPath: string) => { bytes: Uint8Array; fileName: string; ext: string; mime: string }
  'assets:import': (items: ProcessedImage[], target: ImportTarget, opts?: { allowDuplicates?: boolean; batch?: { id: string; label: string } }) => ImportResult
  'assets:batches': () => ImportBatch[]
  'assets:batchUsage': (batchId: string) => { count: number; boards: number; ids: string[] }
  'assets:deleteBatch': (batchId: string) => number
  'assets:usageCount': (ids: string[]) => number
  'assets:deleteMany': (ids: string[]) => number
  'customSegments:list': () => CustomSegment[]
  'customSegments:create': (name: string) => CustomSegment
  'customSegments:rename': (key: string, name: string) => void
  'customSegments:delete': (key: string) => void
  'assets:update': (id: string, patch: AssetMetaPatch) => Asset
  'assets:replace': (id: string, item: ProcessedImage) => Asset
  'assets:delete': (id: string) => boolean
  'assets:usage': (id: string) => AssetUsage[]
  'assets:markUsed': (ids: string[]) => void
  'assets:scanFolder': (root: string) => { rows: FolderScanRow[]; truncated: boolean }
  'assets:counts': (segment: Asset['segment']) => Record<string, number>
  'assets:listDir': (dir: string) => string[]
  'dialog:openImages': (multi: boolean) => string[]
  'dialog:openFolder': () => string | null
  /** Save dialog for an export; remembers the last folder. */
  'export:chooseFile': (defaultName: string, ext: string) => string | null
  'export:write': (filePath: string, bytes: Uint8Array) => { path: string; size: number }
  'app:showItemInFolder': (p: string) => void
  /** A .rdsmood/.rdslib the app was opened with (double-click in Explorer), once. */
  'app:takeOpenFile': () => string | null
  'app:closeReady': () => void
  /** URLs the offline guard cancelled (diagnostics / tests). */
  'app:blockedRequests': () => string[]
  'backup:exportProject': (projectId: string) => { path: string; boards: number; assets: number; missing: string[] } | null
  'backup:importProject': (filePath?: string) => ImportProjectResult | null
  'library:exportLib': () => { path: string; assets: number; missing: string[] } | null
  'library:importLib': (filePath?: string) => ImportLibraryResult | null

  'palettes:list': () => Palette[]
  'palettes:save': (p: { id?: string; name: string; colors: string[]; theme?: string }) => Palette
  'palettes:delete': (id: string) => void
  'brand:get': () => BrandKit
  'brand:save': (kit: BrandKit) => BrandKit
}

export type Channel = keyof IpcContract
export type Args<C extends Channel> = Parameters<IpcContract[C]>
export type Result<C extends Channel> = ReturnType<IpcContract[C]>

/** Main→renderer push events. */
export interface IpcEvents {
  'export:progress': { jobId: string; pct: number; stage: string }
  'library:changed': { reason: string }
  'app:openFile': { path: string }
  /** another PC took over the data folder: switch to read-only */
  'app:readOnly': { heldBy: string }
  /** the window is closing: flush pending saves, then invoke app:closeReady */
  'app:beforeClose': Record<string, never>
}

export interface RdsBridge {
  invoke<C extends Channel>(channel: C, ...args: Args<C>): Promise<Result<C>>
  on<E extends keyof IpcEvents>(event: E, cb: (payload: IpcEvents[E]) => void): () => void
  /** Absolute filesystem path for a File dropped from Explorer (Electron webUtils). */
  pathForFile(file: File): string
}
