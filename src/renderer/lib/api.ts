import { useCallback, useEffect, useRef, useState } from 'react'
import type { Args, Channel, Result } from '@shared/ipc'

export function api<C extends Channel>(channel: C, ...args: Args<C>): Promise<Awaited<Result<C>>> {
  return window.rds.invoke(channel, ...args) as Promise<Awaited<Result<C>>>
}

/** Tiny query hook: runs `fn`, re-runs when deps change or `reload()` is called. */
export function useQuery<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | undefined; loading: boolean; error: string | null; reload: () => void } {
  const [data, setData] = useState<T>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const fnRef = useRef(fn)
  fnRef.current = fn
  useEffect(() => {
    let alive = true
    setLoading(true)
    fnRef.current().then((d) => { if (alive) { setData(d); setError(null) } })
      .catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, loading, error, reload }
}
