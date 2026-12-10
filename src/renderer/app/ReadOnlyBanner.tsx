import { Lock } from 'lucide-react'
import { useUi } from '@renderer/stores/uiStore'

export function ReadOnlyBanner(): React.JSX.Element | null {
  const info = useUi((s) => s.info)
  if (!info?.readOnly) return null
  return (
    <div data-testid="readonly-banner" className="flex items-center justify-center gap-2 bg-brass-soft px-4 py-1.5 text-[12px] text-ink [&_svg]:size-3.5">
      <Lock /> Read-only: this data folder is open on <b>{info.lockHeldBy}</b>. Close it there to make changes here.
    </div>
  )
}
