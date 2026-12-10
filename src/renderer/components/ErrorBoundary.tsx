import { Component, type ErrorInfo, type ReactNode } from 'react'

/** Keeps a rendering bug from blanking the whole window; offers a reload (autosave + recovery journal keep work safe). */
export class ErrorBoundary extends Component<{ children: ReactNode; label?: string }, { error: Error | null }> {
  override state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error): { error: Error } { return { error } }
  override componentDidCatch(error: Error, info: ErrorInfo): void { console.error('[RDS] UI error', error, info.componentStack) }
  override render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div className="grid h-full place-items-center p-10" data-testid="error-boundary">
        <div className="max-w-md text-center">
          <div className="font-display text-3xl">Something went wrong{this.props.label ? ` in ${this.props.label}` : ''}</div>
          <p className="mt-2 text-ink-2">Your work is autosaved. Reloading usually fixes this; unsaved changes are offered for recovery.</p>
          <pre className="mt-3 max-h-32 overflow-auto rounded bg-paper-2 p-2 text-left text-[11px] text-ink-3">{this.state.error.message}</pre>
          <div className="mt-4 flex justify-center gap-2">
            <button className="rounded-lg border border-line px-4 py-2" onClick={() => this.setState({ error: null })}>Try again</button>
            <button className="rounded-lg bg-ink px-4 py-2 text-paper" onClick={() => location.reload()}>Reload</button>
          </div>
        </div>
      </div>
    )
  }
}
