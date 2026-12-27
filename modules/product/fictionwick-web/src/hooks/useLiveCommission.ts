import { useCallback, useEffect, useRef, useState } from 'react'
import { readCommission } from '../services/liveCommission'
import { activeAccess, release } from '../stores/access'
import type { LiveCommission } from '../types/liveCommission'
import type { Job } from '../types/jobs'
import { explain } from '../utils/requests'

export function useLiveCommission() {
  const owner = release ? activeAccess() : undefined
  const [result, setResult] = useState<{ info?: LiveCommission; error?: string }>({})
  const [task, record] = useState<Job>()
  const pending = useRef<AbortController | null>(null)
  const reload = useCallback(async () => {
    if (owner?.role !== 'author' || owner !== activeAccess()) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    try {
      const info = await readCommission(controller.signal)
      if (controller.signal.aborted || owner !== activeAccess()) return
      setResult(previous => JSON.stringify(previous.info) === JSON.stringify(info) ? previous : { info })
      return info
    } catch (err) {
      if (!controller.signal.aborted && owner === activeAccess()) setResult({ error: explain(err) })
    }
  }, [owner])
  useEffect(() => {
    if (!owner) return
    function visible() { if (!document.hidden) void reload() }
    void reload()
    document.addEventListener('visibilitychange', visible)
    return () => {
      pending.current?.abort()
      document.removeEventListener('visibilitychange', visible)
    }
  }, [reload, owner])
  return owner ? { ...result, reload, task, record } : undefined
}
