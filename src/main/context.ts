import type { DB } from './db/connection'
import type { AppConfig, DataPaths } from './storage/dataFolder'

/** Mutable app context shared by IPC handlers (swapped when the data folder changes). */
export interface AppContext {
  db: DB
  paths: DataPaths
  config: AppConfig
  configFile: string
  readOnly: boolean
  lockHeldBy: string | null
  version: string
}
