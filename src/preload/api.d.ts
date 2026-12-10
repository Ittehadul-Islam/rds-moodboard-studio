import type { RdsBridge } from '../shared/ipc'

declare global {
  interface Window { rds: RdsBridge }
}
export {}
