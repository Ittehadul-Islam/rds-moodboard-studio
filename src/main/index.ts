import path from 'node:path'
import fs from 'node:fs'
import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron'
import { pathToFileURL } from 'node:url'
import { openContext, openDataDir } from './bootstrap'
import { createHandlers, isWriteChannel } from './ipc/handlers'
import type { AppContext } from './context'
import { acquireLock, copyDataFolder, releaseLock, writeConfig } from './storage/dataFolder'
import type { AppInfo } from '@shared/ipc'

protocol.registerSchemesAsPrivileged([
  { scheme: 'rds-asset', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
])

// Fully offline: no Chromium component updates, no background networking.
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('disable-background-networking')

if (process.env.RDS_USER_DATA) app.setPath('userData', process.env.RDS_USER_DATA)

let ctx: AppContext
let mainWindow: BrowserWindow | null = null
let lockTimer: NodeJS.Timeout | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700, show: false, backgroundColor: '#1b1917',
    title: 'RDS Moodboard Studio', autoHideMenuBar: true,
    icon: path.join(__dirname, '../../resources/icon.png'),
    webPreferences: { preload: path.join(__dirname, '../preload/index.js'), sandbox: false, contextIsolation: true, nodeIntegration: false }
  })
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  if (process.env.ELECTRON_RENDERER_URL) void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
}

function startLockRefresh(): void {
  if (lockTimer) clearInterval(lockTimer)
  if (ctx.readOnly) return
  lockTimer = setInterval(() => acquireLock(ctx.paths.lock), 30_000)
}

function registerIpc(): void {
  const electronHandlers: Record<string, (...a: never[]) => unknown> = {
    'app:openPath': (p: string) => { void shell.openPath(p) },
    'app:showItemInFolder': (p: string) => { shell.showItemInFolder(p) },
    'export:chooseFile': async (defaultName: string, ext: string): Promise<string | null> => {
      const dir = ctx.config.lastExportDir && fs.existsSync(ctx.config.lastExportDir) ? ctx.config.lastExportDir : app.getPath('documents')
      const r = await dialog.showSaveDialog(mainWindow!, { title: 'Export moodboard', defaultPath: path.join(dir, `${defaultName}.${ext}`), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] })
      if (r.canceled || !r.filePath) return null
      const file = path.extname(r.filePath) ? r.filePath : `${r.filePath}.${ext}`
      ctx.config.lastExportDir = path.dirname(file); writeConfig(ctx.configFile, ctx.config)
      return file
    },
    'export:write': async (filePath: string, bytes: Uint8Array): Promise<{ path: string; size: number }> => {
      const tmp = `${filePath}.part`
      await fs.promises.writeFile(tmp, bytes)
      await fs.promises.rename(tmp, filePath)
      return { path: filePath, size: bytes.byteLength }
    },
    'dialog:openImages': async (multi: boolean): Promise<string[]> => {
      const r = await dialog.showOpenDialog(mainWindow!, { title: 'Import images', properties: multi ? ['openFile', 'multiSelections'] : ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }] })
      return r.canceled ? [] : r.filePaths
    },
    'dialog:openFolder': async (): Promise<string | null> => {
      const r = await dialog.showOpenDialog(mainWindow!, { title: 'Import a folder', properties: ['openDirectory'] })
      return r.canceled ? null : r.filePaths[0] ?? null
    },
    'app:chooseDataFolder': async (move: boolean): Promise<AppInfo | null> => {
      const r = await dialog.showOpenDialog(mainWindow!, { title: 'Choose data folder', properties: ['openDirectory', 'createDirectory'] })
      const dir = r.filePaths[0]
      if (r.canceled || !dir) return null
      if (move) copyDataFolder(ctx.paths.root, dir)
      ctx.db.close(); releaseLock(ctx.paths.lock)
      ctx.config = { ...ctx.config, dataDir: dir }
      writeConfig(ctx.configFile, ctx.config)
      ctx = openDataDir(ctx); startLockRefresh()
      return handlers()['app:info']!()
    }
  }
  const handlers = (): ReturnType<typeof createHandlers> => createHandlers(ctx)
  ipcMain.handle('rds', async (_e, channel: string, ...args: unknown[]) => {
    if (ctx.readOnly && isWriteChannel(channel)) throw new Error('Data folder is open on another PC — read-only mode')
    const h = (handlers() as Record<string, ((...a: unknown[]) => unknown) | undefined>)[channel] ?? (electronHandlers[channel] as ((...a: unknown[]) => unknown) | undefined)
    if (!h) throw new Error(`Unknown IPC channel: ${channel}`)
    return await h(...args)
  })
}

function registerProtocol(): void {
  // rds-asset://lib/<rel>  → data/library/<rel>;  rds-asset://thumb/<rel> → data/thumbs/<rel>
  protocol.handle('rds-asset', (req) => {
    const u = new URL(req.url)
    const base = u.host === 'thumb' ? ctx.paths.thumbs : ctx.paths.library
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '')
    const full = path.resolve(base, rel)
    if (!full.startsWith(path.resolve(base))) return new Response('Forbidden', { status: 403 })
    return net.fetch(pathToFileURL(full).toString()).then((res) => {
      const headers = new Headers(res.headers)
      headers.set('Access-Control-Allow-Origin', '*')
      if (full.endsWith('.svg')) headers.set('Content-Type', 'image/svg+xml')
      headers.set('Cache-Control', 'max-age=31536000, immutable')
      return new Response(res.body, { status: res.status, headers })
    })
  })
}

const gotLock = process.env.RDS_E2E ? true : app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else {
  app.on('second-instance', () => { if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus() } })
  void app.whenReady().then(() => {
    ctx = openContext({
      userDataDir: app.getPath('userData'),
      defaultDataDir: path.join(app.getPath('appData'), 'RDSMoodboard'),
      version: app.getVersion(),
      dataDirOverride: process.env.RDS_DATA_DIR
    })
    registerProtocol()
    registerIpc()
    startLockRefresh()
    createWindow()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => {
    if (lockTimer) clearInterval(lockTimer)
    if (ctx) { try { ctx.db.close() } catch { /* already closed */ } if (!ctx.readOnly) releaseLock(ctx.paths.lock) }
  })
}
