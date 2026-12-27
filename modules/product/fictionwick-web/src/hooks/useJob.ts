import { useCallback, useEffect, useRef, useState } from 'react'
import { controlJob, readHistory, readProgress, readResumeCost } from '../services/jobs'
import { readWorkspace } from '../services/workspaces'
import { hasCommissionBudget } from '../types/liveCommission'
import { resumePrivate } from '../services/projects'
import { activeAccess } from '../stores/access'
import { forgetContinuation, recallContinuation } from '../stores/continuation'
import { useWorkspace } from '../stores/workspace'
import { explain, notes, uncertain } from '../utils/requests'
import type { Approval, Control, FillRequest, Job, JobPage, RevisionApproval, Trace } from '../types/jobs'

const interval = Number(import.meta.env.VITE_POLL_MS) || 2000

export function useHistory() {
  const { data: { project }, receipt, guest, commission } = useWorkspace()
  const [history, setHistory] = useState<JobPage>()
  const [error, setError] = useState('')
  const [selected, select] = useState('')
  const id = guest ? undefined : project?.id
  const original = commission?.info?.project_id === id ? commission?.info?.job_id : undefined
  const turn = useRef(0)
  const load = useCallback(async (page: number, latest = false) => {
    if (!id) return
    const current = ++turn.current
    try {
      const next = await readHistory(id, page)
      if (current !== turn.current) return
      setError('')
      setHistory(next)
      if (latest) select(receipt || original || next.items[0]?.id || '')
    } catch (err) {
      if (current === turn.current) setError(explain(err))
    }
  }, [id, receipt, original])
  useEffect(() => {
    if (receipt) select(receipt)
    void load(1, true)
  }, [load, receipt])
  return { history, error, selected, select, load }
}

// Mounted with a key per job. A control action invalidates any prior in-flight read.
export function useJob(project: string, id: string) {
  const { data: { version, config_version }, refresh, commission } = useWorkspace()
  const record = commission?.record
  const [job, setJob] = useState<Job>()
  const [events, setEvents] = useState<Trace[]>([])
  const [error, setError] = useState('')
  const [pending, setPending] = useState<Control>()
  const [controlError, setControlError] = useState('')
  const [generation, setGeneration] = useState(0)
  const cursor = useRef(0)
  const running = useRef(false)
  const request = useRef<{ action: Control; id: string; version: number } | null>(null)
  const polling = useRef<AbortController | null>(null)
  const revisionReceipt = 'revisionReceipt.' + id

  useEffect(() => {
    if (pending) return
    const controller = new AbortController()
    polling.current = controller
    const { signal } = controller
    let timer: number
    async function update() {
      if (signal.aborted) return
      try {
        // A lost receipt is a read-only recovery, never a second resume.
        const local = notes(project)
        const outstanding = local.get(revisionReceipt)
        if (outstanding) {
          const history = await readHistory(project, 1, outstanding)
          if (signal.aborted) return
          if (!history.items.some(row => row.id === id && row.mode === 'live' && row.scope === 'full')) {
            throw new Error('还未查到修订回执，请稍后重查原任务。没有重新发送。')
          }
          local.set(revisionReceipt, '')
          setControlError('')
        }
        while (!signal.aborted) {
          const page = await readProgress(project, id, cursor.current, signal)
          if (signal.aborted) return
          setJob(page.job)
          if (page.job.mode === 'live' && page.job.scope === 'full') record?.(page.job)
          if (page.job.scope === 'review') {
            const report = page.job.results.find(r => r.kind === 'review')
            if (report) notes(project).set('review.' + report.id, id)
          }
          setError('')
          if (page.events.length) {
            setEvents(old => {
              const rows = new Map(old.map(event => [event.seq, event]))
              for (const event of page.events) rows.set(event.seq, event)
              return [...rows.values()].sort((a, b) => a.seq - b.seq)
            })
          }
          cursor.current = Math.max(cursor.current, page.next_after)
          if (page.has_more) continue
          if (page.job.status === 'running') {
            if ((page.job.scope === 'review' || page.job.scope === 'fill' || page.job.scope === 'full') && page.events.length) await refresh()
            if (!signal.aborted) timer = window.setTimeout(update, interval)
          } else {
            if (['ready', 'completed', 'cancelled'].includes(page.job.status)) void forgetContinuation(page.job)
            await refresh(id)
          }
          break
        }
      } catch (err) {
        if (signal.aborted) return
        setError(explain(err))
        if (uncertain(err)) timer = window.setTimeout(update, interval)
      }
    }
    void update()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [project, id, refresh, pending, generation, record, revisionReceipt])

  async function control(action: Control, live?: FillRequest['live'], methods = false, revision?: RevisionApproval, approval?: Approval) {
    if (!job || running.current) return
    running.current = true
    const local = notes(project)
    polling.current?.abort()
    setPending(action)
    setControlError('')
    if (revision || approval || request.current?.action !== action) {
      request.current = { action, id: crypto.randomUUID(), version }
    }
    try {
      const access = activeAccess()
      if (action === 'resume' && commission && job.mode === 'live') {
        const [info, workspace] = await Promise.all([commission.reload(), readWorkspace(project),
          revision && readResumeCost(job, AbortSignal.timeout(15000))])
        if (access !== activeAccess()) return
        if (workspace.version !== version || info?.state !== 'bound' || info.reason ||
            info.project_id !== project || info.job_id !== id || job.totals.unknown || Number(job.totals.reserved) ||
            info.cap_cny !== live?.cap_cny || info.config_version !== live.config_version || methods || !hasCommissionBudget(info, job) ||
            JSON.stringify(commission.info) !== JSON.stringify(info)) {
          await refresh()
          throw new Error('委托依据或费用有变化，未继续执行。')
        }
      }
      const original = action === 'resume' && access?.role === 'author' && await recallContinuation(job)
      if (access !== activeAccess()) return
      if (revision) local.set(revisionReceipt, request.current.id)
      const ack = original
        ? await resumePrivate(job, request.current.version, request.current.id, original)
        : await controlJob(job, action, request.current.version, request.current.id, live, methods,
          access?.role === 'author' ? config_version : undefined, revision, approval)
      request.current = null
      // Render the acknowledged reason and missing steps together, so controls stay put.
      if (action === 'pause') {
        const { job: paused } = await readProgress(project, id, cursor.current, new AbortController().signal)
        setJob(paused)
      } else setJob({ ...job, status: ack.status, reason: null })
    } catch (err) {
      if (revision && !uncertain(err)) local.set(revisionReceipt, '')
      if (revision || !uncertain(err)) request.current = null
      setControlError(explain(err) + ' Check the status of the original task.')
    } finally {
      running.current = false
      setPending(undefined)
      setGeneration(n => n + 1)
    }
  }
  return { job, events, pending, control, controlError, error, retry: () => setGeneration(n => n + 1) }
}
