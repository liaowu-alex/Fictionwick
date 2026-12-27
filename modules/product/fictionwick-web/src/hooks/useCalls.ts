import { hasRole } from '../stores/access'
import { useEffect, useState } from 'react'
import type { CallQuery, Ledger } from '../types/billing'
import { readCalls } from '../services/calls'
import { explain } from '../utils/requests'

const balanceQuery: CallQuery = { page_size: 1 }

export function useCalls(query = balanceQuery) {
  const [generation, setGeneration] = useState(0)
  const [result, setResult] = useState<{ data?: Ledger; error?: string }>()
  useEffect(() => {
    if (query === balanceQuery && hasRole('author')) return
    const controller = new AbortController()
    const { signal } = controller
    setResult(undefined)
    readCalls(query, signal).then(
      data => { if (!signal.aborted) setResult({ data }) },
      err => { if (!signal.aborted) setResult({ error: explain(err) }) },
    )
    return () => controller.abort()
  }, [query, generation])
  return { ...result, reload: () => setGeneration(n => n + 1) }
}
