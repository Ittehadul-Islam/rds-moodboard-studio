import path from 'node:path'
import fs from 'node:fs'
import { app, BrowserWindow, dialog, ipcMain, net, protocol, session, shell } from 'electron'
import { pathToFileURL } from 'node:url'
import { openContext, openDataDir } from './bootstrap'
import { createHandlers, isWriteChannel } from './ipc/handlers'
import type { AppContext } from './context'
import { acquireLock, copyDataFolder, releaseLock, writeConfig } from './storage/dataFolder'
import type { AppInfo } from '@shared/ipc'
import { exportProject, importProject, isRdsFile, fileExists } from './backup/rdsmood'
import { exportLibrary, importLibrary } from './backup/rdslib'
import { getProject } from './db/repos/projects'
import { safeFileName } from '@shared/export/types'

/** A .rdsmood / .rdslib passed on the command line (Explorer double-click / file association). */
const fileFromArgv = (argv: string[]): string | null => argv.slice(1).find((a) => isRdsFile(a) && fileExists(a)) ?? null
let pendingOpenFile: string | null = fileFromArgv(process.argv)

protocol.registerSchemesAsPrivileged([
  { scheme: 'rds-asset', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
])

// Fully offline: no Chromium component updates, no background networking.
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-features', 'SpellcheckService,OptimizationHints,MediaRouter,AutofillServerCommunication,CertificateTransparencyComponentUpdater')
app.commandLine.appendSwitch('no-pings')

/** Offline guarantee: the app never talks to the network. Anything that is not a local/app scheme is cancelled and counted. */
export const blockedRequests: string[] = []
function enforceOffline(): void {
  const ses = session.defaultSession
  ses.setSpellCheckerEnabled(false)
  ses.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/')
  ses.webRequest.onBeforeRequest((d, cb) => {
    const local = /^(file|devtools|rds-asset|data|blob|chrome|chrome-extension):/i.test(d.url) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(d.url)
    if (!local) blockedRequests.push(d.url)
    cb({ cancel: !local })
  })
}

if (process.env.RDS_USER_DATA) app.setPath('userData', process.env.RDS_USER_DATA)

let ctx: AppContext
let mainWindow: BrowserWindow | null = null
let lockTimer: NodeJS.Timeout | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700, show: false, backgroundColor: '#1b1917',
    title: 'RDS Moodboard Studio', autoHideMenuBar: true,
    icon: path.join(__dirname, '../../resources/icon.png'),
    webPreferences: { preload: path.join(__dirname, '../preload/index.js'), sandbox: false, contextIsolation: true, nodeIntegration: false, spellcheck: false }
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
    'app:blockedRequests': () => [...blockedRequests],
    'app:takeOpenFile': () => { const f = pendingOpenFile; pendingOpenFile = null; return f },
    'backup:exportProject': async (projectId: string) => {
      const p = getProject(ctx.db, projectId)
      if (!p) throw new Error('Project not found')
      const r = await dialog.showSaveDialog(mainWindow!, { title: 'Back up project', defaultPath: path.join(app.getPath('documents'), `${safeFileName(p.name)}.rdsmood`), filters: [{ name: 'RDS project', extensions: ['rdsmood'] }] })
      if (r.canceled || !r.filePath) return null
      return { path: r.filePath, ...(await exportProject(ctx.db, ctx.paths, projectId, r.filePath, app.getVersion())) }
    },
    'backup:importProject': async (filePath?: string) => {
      const f = filePath ?? (await dialog.showOpenDialog(mainWindow!, { title: 'Import project', properties: ['openFile'], filters: [{ name: 'RDS project', extensions: ['rdsmood'] }] })).filePaths[0]
      if (!f) return null
      const r = await importProject(ctx.db, ctx.paths, f)
      mainWindow?.webContents.send('library:changed', { reason: 'import' })
      return r
    },
    'library:exportLib': async () => {
      const r = await dialog.showSaveDialog(mainWindow!, { title: 'Export library', defaultPath: path.join(app.getPath('documents'), 'Office library.rdslib'), filters: [{ name: 'RDS library', extensions: ['rdslib'] }] })
      if (r.canceled || !r.filePath) return null
      return { path: r.filePath, ...(await exportLibrary(ctx.db, ctx.paths, r.filePath, app.getVersion())) }
    },
    'library:importLib': async (filePath?: string) => {
      const f = filePath ?? (await dialog.showOpenDialog(mainWindow!, { title: 'Import library', properties: ['openFile'], filters: [{ name: 'RDS library', extensions: ['rdslib'] }] })).filePaths[0]
      if (!f) return null
      const r = await importLibrary(ctx.db, ctx.paths, f)
      mainWindow?.webContents.send('library:changed', { reason: 'import' })
      return r
    },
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
  app.on('second-instance', (_e, argv) => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
    const f = fileFromArgv(argv)
    if (f) mainWindow.webContents.send('app:openFile', { path: f })
  })
  void app.whenReady().then(() => {
    ctx = openContext({
      userDataDir: app.getPath('userData'),
      defaultDataDir: path.join(app.getPath('appData'), 'RDSMoodboard'),
      version: app.getVersion(),
      dataDirOverride: process.env.RDS_DATA_DIR
    })
    enforceOffline()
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
