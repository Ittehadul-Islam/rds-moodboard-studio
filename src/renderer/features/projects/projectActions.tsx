import type { Route } from '@renderer/stores/uiStore'

/** Header slot for project-level actions (export/backup buttons are added in M5/M6). */
export function projectActions(_projectId: string, _navigate: (r: Route) => void): React.JSX.Element | null {
  return null
}
