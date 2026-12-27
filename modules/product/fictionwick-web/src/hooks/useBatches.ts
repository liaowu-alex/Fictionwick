import { useCallback, useEffect, useRef, useState } from 'react'
import { controlBatch, editBatch, listBatches, readBatch, reviewBatch } from '../services/batches'
import { ApiError } from '../services/client'
import { activeAccess } from '../stores/access'
import { useAccess } from '../stores/AccessProvider'
import type { BatchControl, BatchDetail, BatchEdit, BatchList, BatchReceipt, BatchVersion,
  ReviewAction, ReviewReceipt, RightInput } from '../types/batches'
import { matchingRight } from '../components/Batches/ranges'
import { explain, uncertain } from '../utils/requests'

// AccessProvider has one exit prompt. Each dirty form owns only its own marker.
type Register = NonNullable<ReturnType<typeof useAccess>>['register']
const draftForms = new WeakMap<Register, Set<symbol>>()

export function useBatchDraft(dirty: boolean) {
  const register = useAccess()?.register
  useEffect(() => {
    if (!dirty || !register) return
    const form = Symbol()
    const forms = draftForms.get(register) ?? new Set<symbol>()
    if (!forms.size) {
      draftForms.set(register, forms)
      register({ discard: async () => {} })
    }
    forms.add(form)
    return () => {
      forms.delete(form)
      if (!forms.size) {
        draftForms.delete(register)
        register()
      }
    }
  }, [register, dirty])
}

export function useBatchList(projectId?: string, enabled = true) {
  const [list, setList] = useState<BatchList>()
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [check, setCheck] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const { signal } = controller
    setError('')
    setList(undefined)
    listBatches(projectId, page, undefined, signal).then(
      data => { if (!signal.aborted) setList(data) },
      err => { if (!signal.aborted) setError(explain(err)) },
    )
    return () => controller.abort()
  }, [enabled, projectId, page, check])
  return { list, page, setPage, error, reload: () => setCheck(n => n + 1) }
}

type Edit = (command: BatchEdit) => Promise<BatchReceipt>
type Decide = (version: number, decision: ReviewAction) => Promise<BatchVersion>
type EditSequence = (edit: Edit, signal: AbortSignal, decide: Decide) => Promise<BatchVersion>
const refreshChannel = 'talewick.scoped.batches'

// The router remounts this hook on a scope, project or batch change. A write
// supersedes pending reads. Losing a receipt only permits a lookup by its ID.
export function useBatches(projectId: string | undefined, id: string | null, open: (id: string) => void) {
  const [doc, setDoc] = useState<BatchDetail>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState<ReviewReceipt>()
  const reading = useRef<AbortController | null>(null)
  const writing = useRef<AbortController | null>(null)
  const channel = useRef<BroadcastChannel | null>(null)

  const refresh = useCallback(async (clear = false) => {
    if (clear) {
      setDoc(undefined)
      setReceipt(undefined)
    }
    if (!id || writing.current) return
    reading.current?.abort()
    const controller = new AbortController()
    reading.current = controller
    try {
      const next = await readBatch(projectId, id, controller.signal)
      if (!controller.signal.aborted) {
        setDoc(next)
        setError('')
      }
    } catch (err) {
      if (controller.signal.aborted) return
      if (!uncertain(err)) setDoc(undefined)
      setError(explain(err))
    }
  }, [id, projectId])

  useEffect(() => {
    void refresh()
    function recheck() { if (!document.hidden) void refresh(true) }
    document.addEventListener('visibilitychange', recheck)
    if (id && typeof BroadcastChannel !== 'undefined') {
      const listener = new BroadcastChannel(refreshChannel)
      channel.current = listener
      // No resource identifiers, content or session values cross tabs.
      listener.onmessage = () => { void refresh(true) }
    }
    return () => {
      document.removeEventListener('visibilitychange', recheck)
      reading.current?.abort()
      writing.current?.abort()
      channel.current?.close()
    }
  }, [id, refresh])

  useEffect(() => {
    if (!doc || busy || pending || error || !['queued', 'running'].includes(doc.state)) return
    const timer = window.setTimeout(() => { void refresh() }, 2000)
    return () => window.clearTimeout(timer)
  }, [doc, busy, pending, error, refresh])

  async function submit(operation: EditSequence | BatchControl | null, invalidate = false) {
    if (writing.current || !activeAccess() || (pending && operation)) return
    const controller = new AbortController()
    const signal = controller.signal
    writing.current = controller
    reading.current?.abort()
    // Withdrawing a right clears content before the write. A replacement
    // hides the old projection in the form and may still fail file checks.
    if (invalidate && typeof operation !== 'function') setDoc(undefined)
    setBusy(true)
    setError('')
    setReceipt(undefined)
    let request = pending
    const edit: Edit = command => {
      signal.throwIfAborted()
      request = crypto.randomUUID()
      return editBatch(projectId, request, command, signal)
    }
    const decide: Decide = async (version, decision) => {
      signal.throwIfAborted()
      if (!id) throw new Error('请重新打开记录。')
      request = crypto.randomUUID()
      const result = await reviewBatch(id, request, version, decision, signal)
      signal.throwIfAborted()
      setReceipt(result)
      return { batch_id: id, version: result.version }
    }
    let nextId: string | undefined
    let failure = ''
    try {
      if (typeof operation === 'function') nextId = (await operation(edit, signal, decide)).batch_id
      else if (operation && id) {
        request = crypto.randomUUID()
        nextId = (await controlBatch(id, request, operation, signal)).batch_id
      }
    } catch (err) {
      if (signal.aborted) return
      if (!uncertain(err) || !request) {
        failure = explain(err)
        if (err instanceof ApiError && ['CONFLICT', 'FORBIDDEN', 'NOT_FOUND', 'LIMIT'].includes(err.code)) {
          setDoc(undefined)
          nextId = id ?? undefined
        }
      }
    }
    if (signal.aborted) return
    if (invalidate && !failure) {
      setDoc(undefined)
      channel.current?.postMessage('refresh')
    }
    if (!nextId && !failure && request) {
      setPending(request)
      try {
        const { items } = await listBatches(projectId, 1, request, signal)
        nextId = items[0]?.batch_id
        if (!nextId) failure = '暂未查到回执。请稍后按原请求号重查，或返回核对记录。'
      } catch (err) { failure = explain(err) }
    }
    if (signal.aborted) return
    writing.current = null
    if (nextId) {
      setPending('')
      if (id === nextId) await refresh()
      else open(nextId)
    }
    if (failure) setError(failure)
    setBusy(false)
  }

  function review(decision: Exclude<ReviewAction, { kind: 'assign' | 'report' }>) {
    if (!doc || projectId) return
    void submit((_edit, _signal, decide) => decide(doc.version, decision), decision.kind === 'incident')
  }

  function assign(claim_id: string, right: RightInput) {
    if (!doc || !right.recipient_id || right.purpose !== 'verify') return
    void submit(async (edit, signal, decide) => {
      let current = doc
      if (!matchingRight(doc, right)) {
        const grant = await edit({ kind: 'rights', version: doc.version, batch_id: doc.batch_id, right })
        current = await readBatch(projectId, doc.batch_id, signal)
        if (current.version !== grant.version) throw new ApiError('记录有变化，请重新核对。', 'CONFLICT')
      }
      const permission = matchingRight(current, right)
      if (!permission) throw new ApiError('受托许可已失效，请重新核对。', 'FORBIDDEN')
      return decide(current.version, { kind: 'assign', claim_id, right_id: permission.right_id })
    })
  }

  const assignment = doc && doc.version === receipt?.version ? receipt.assignment_id : undefined
  return { doc, error, pending, busy, submit, refresh, review, assign, assignment }
}
export type BatchActions = ReturnType<typeof useBatches>
