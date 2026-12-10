import { api } from './api'

/** Work that must finish before the window closes (e.g. saving the open board). The main process waits up to 4 s. */
const tasks = new Set<() => Promise<void>>()
export function onBeforeClose(task: () => Promise<void>): () => void {
  tasks.add(task)
  return () => { tasks.delete(task) }
}
export function installBeforeClose(): () => void {
  return window.rds.on('app:beforeClose', () => {
    void Promise.allSettled([...tasks].map((t) => t())).then(() => api('app:closeReady'))
  })
}
