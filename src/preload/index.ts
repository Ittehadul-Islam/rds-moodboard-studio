import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Channel, IpcEvents, RdsBridge } from '@shared/ipc'

const bridge: RdsBridge = {
  invoke: (channel: Channel, ...args: unknown[]) => ipcRenderer.invoke('rds', channel, ...args),
  on: <E extends keyof IpcEvents>(event: E, cb: (payload: IpcEvents[E]) => void) => {
    const h = (_: unknown, p: IpcEvents[E]): void => cb(p)
    ipcRenderer.on(event, h)
    return () => { ipcRenderer.removeListener(event, h) }
  },
  pathForFile: (file: File) => webUtils.getPathForFile(file)
} as RdsBridge

contextBridge.exposeInMainWorld('rds', bridge)
