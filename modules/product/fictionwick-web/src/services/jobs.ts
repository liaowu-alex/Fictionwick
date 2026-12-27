import { client } from './client'
import { readCalls } from './calls'
import { readWorkspace } from './workspaces'
import { fillGrant, fullGrant, stylePermission } from './projects'
import { notes } from '../utils/requests'
import type { Approval, Control, FillRequest, Job, JobPage, Progress, RevisionApproval, Status } from '../types/jobs'
import { cny, hasRevision, nano, revisionApproval } from '../types/liveCommission'
import type { Call } from '../types/billing'

export async function readHistory(project_id: string, page = 1, request_id?: string) {
  const result = await client.get<never, JobPage>('/jobs', {
    params: { project_id, request_id, page, page_size: 30 },
  })
  if (result.items.some(item => item.project_id !== project_id)) throw new Error('任务与当前项目不符。')
  return result
}

export async function readProgress(project: string, id: string, after: number, signal: AbortSignal) {
  const result = await client.get<never, Progress>('/jobs/' + encodeURIComponent(id), {
    params: { after }, signal,
  })
  if (result.job.id !== id || result.job.project_id !== project ||
      result.events.some(event => event.run_id !== id) || (result.has_more && result.next_after <= after)) {
    throw new Error('进度与当前任务不符，请重新读取。')
  }
  return result
}

export async function batchOwner(id: string) {
  const { job } = await client.get<never, Progress>('/jobs/' + encodeURIComponent(id))
  if (job.id !== id || job.scope !== 'fill' && job.scope !== 'full') throw new Error('请重新读取批量任务。')
  return job.project_id
}

function ledgerGroup(rows: Call[]) {
  const sent = rows.filter(row => row.status !== 'blocked' && row.status !== 'reserved')
  const invalid = sent.filter(row => row.error_code === 'INVALID_OUTPUT')
  return {
    sent: sent.length, refused: invalid.length, invalidIds: invalid.map(row => row.id), unsent: rows.length - sent.length,
    rate: sent.length ? (100 * invalid.length / sent.length).toFixed(2) + '%' : null,
    estimate: cny(sent.reduce((sum, row) => sum + nano(row.estimate ?? '0'), 0n)),
    actual: sent.some(row => row.actual !== null)
      ? cny(sent.reduce((sum, row) => sum + nano(row.actual ?? '0'), 0n)) : null,
  }
}

// Read every page before confirming. The original 85 calls are a historical
// comparison only. The server issues the offer for the current step.
export async function readRevisionLedger(job: Job, signal: AbortSignal) {
  const query = { job_id: job.id, page_size: 100, token_summary: true }
  const ledger = await readCalls(query, signal)
  const rows: Call[] = [...ledger.items]
  const { summary, pagination } = ledger
  const mismatch = new Error('本次委托的逐笔费用与进度不符，请重查原任务。')
  for (let page = 2; page <= pagination.total_pages; page++) {
    const next = await readCalls({ ...query, page }, signal)
    if (next.pagination.page !== page || next.pagination.total_items !== pagination.total_items ||
        next.summary.effective !== summary.effective || next.summary.reserved !== summary.reserved) throw mismatch
    rows.push(...next.items)
  }
  if (rows.length !== pagination.total_items || new Set(rows.map(r => r.id)).size !== rows.length ||
      rows.some(r => r.job_id !== job.id || r.project_id !== job.project_id || r.mode !== 'live') ||
      summary.unknown !== job.totals.unknown || summary.effective !== job.totals.effective ||
      summary.reserved !== job.totals.reserved || summary.estimated !== job.totals.estimated ||
      summary.actual !== job.totals.actual ||
      rows.reduce((sum, r) => sum + nano(r.actual ?? r.estimate ?? '0'), 0n) !== nano(summary.effective) ||
      rows.reduce((sum, r) => sum + nano(r.reserved), 0n) !== nano(summary.reserved)) throw mismatch
  const ordered = rows.toReversed()
  return { ...ledger, items: rows, original: ledgerGroup(ordered.slice(0, 85)), added: ledgerGroup(ordered.slice(85)) }
}

// Compare the same task's progress and full ledger totals before every new consent.
export async function readResumeCost(job: Job, signal: AbortSignal) {
  const revision = hasRevision(job)
  const [{ job: current }, ledger] = await Promise.all([
    readProgress(job.project_id, job.id, 0, signal),
    revision ? readRevisionLedger(job, signal) : readCalls({ job_id: job.id }, signal),
  ])
  const { summary, items } = ledger
  if (revision && (!revisionApproval(current) || JSON.stringify(current.results) !== JSON.stringify(job.results) ||
      ledger.enough !== true || items.some(r => !['estimated', 'verified', 'blocked'].includes(r.status))) ||
      current.status !== job.status || current.mode !== 'live' || current.scope !== 'full' ||
      current.step_count !== job.step_count || current.call_count !== job.call_count ||
      current.stage !== job.stage || current.round !== job.round ||
      JSON.stringify([current.chapter_ids, current.done, current.remaining]) !==
        JSON.stringify([job.chapter_ids, job.done, job.remaining]) ||
      current.correction_used !== job.correction_used || summary.unknown || Number(summary.reserved) ||
      current.totals.unknown || Number(current.totals.reserved) ||
      current.totals.effective !== summary.effective || job.totals.effective !== summary.effective ||
      items.some(item => item.job_id !== job.id || item.project_id !== job.project_id || item.mode !== 'live')) {
    throw new Error('委托进度或费用已变，请重查原任务。')
  }
  const latest = items.find(item => item.status !== 'blocked')
  const number = latest?.chapter_id ? current.chapter_ids.indexOf(latest.chapter_id) + 1 : 0
  const chapter = current.status === 'paused' && current.round === 0 &&
    latest?.role === 'writer' && current.remaining[0] === latest.chapter_id &&
    (latest.stage === 'draft' || latest.stage === 'correct') ? number : 0
  return { effective: summary.effective, latest, chapter }
}

export async function originalFill(job: Job) {
  const revision = job.results.find(r => r.kind === 'fill_selection' && r.id === job.id)?.revision_id
  if (!revision) throw new Error('缺少本次补章底稿，请检查任务记录。')
  const { project } = await readWorkspace(job.project_id, revision)
  const chapters = project!.revision.chapters
  const items = chapters.flatMap((c, i) => job.chapter_ids.includes(c.id) ? [{ ...c, number: i + 1 }] : [])
  if (!items.length || items.length !== job.chapter_ids.length ||
      items.some((c, i) => c.id !== job.chapter_ids[i] || c.body.trim())) {
    throw new Error('原授权清单与受理底稿不符，请核对后重新委托。')
  }
  const kind = items.length === chapters.filter(c => !c.body.trim()).length ? 'all' : 'selected'
  return { items, fill_selection: { kind, chapter_ids: job.chapter_ids } as FillRequest['fill_selection'] }
}

export async function controlJob(job: Job, action: Control, version: number, request_id: string,
  live?: FillRequest['live'], methods = false, config_version?: number, revision?: RevisionApproval, consent?: Approval) {
  const request = { id: job.id, action, request_id }
  if (action === 'resume' && job.mode !== 'demo' && (!live || job.scope !== 'fill' && job.scope !== 'full')) {
    throw new Error('继续前须重新确认外发范围和费用。')
  }
  const fill = action === 'resume' && job.scope === 'fill' ? await originalFill(job) : undefined
  const delegation = action === 'resume' && job.scope === 'chapter'
    ? notes(job.project_id).get('delegation.' + job.id) : ''
  const permissions = delegation ? stylePermission(JSON.parse(delegation)) : undefined
  const waiting = job.pending_approval
  if (action === 'resume' && (revision || hasRevision(job)) &&
      (!revision || methods || !live || JSON.stringify(revision) !== JSON.stringify(revisionApproval(job)))) {
    throw new Error('本次修订需要重新核对原任务、版本与费用。')
  }
  // A stored stop describes what needs approval. It cannot itself authorize a resume.
  if (action === 'resume' && (waiting || consent) &&
      (revision || !waiting || !consent || job.status !== 'waiting' || waiting.job_id !== job.id ||
        waiting.scope !== job.scope || consent.pending_id !== waiting.pending_id || consent.operation !== waiting.operation ||
        consent.candidate_id !== waiting.candidate_id || consent.target_id !== waiting.target_id || !consent.continue_run)) {
    throw new Error('请核对原任务，重新同意这处修改后再继续。')
  }
  const approval = revision ?? consent
  const result = await client.post<never, { job_id: string; status: Status }>('/jobs',
    action === 'resume'
      ? { ...request, version, mode: job.mode, approval, grant: job.scope === 'full' ? fullGrant(methods, live, config_version) : fill
          ? fillGrant({ fill_selection: fill.fill_selection, live })
          : { scope: job.scope, confirm_live: false, permissions,
              ...(job.scope === 'review' && { config_version }) } }
      : request)
  if (result.job_id !== job.id) throw new Error('回执与当前任务不符，请检查任务记录。')
  return result
}

// Join analysis history by immutable result references. Job order alone cannot
// identify a corrected observation or the version on which a suggestion ran.
export async function readAnalyses(project: string, signal: AbortSignal) {
  const jobs: Job[] = []
  let page = 1
  while (!signal.aborted) {
    const { items, pagination } = await readHistory(project, page)
    for (const brief of items) {
      if (signal.aborted) break
      if (brief.scope === 'analysis') jobs.push((await readProgress(project, brief.id, 0, signal)).job)
    }
    if (++page > pagination.total_pages) break
  }
  return jobs
}

// Resolve choices against the job which actually produced this plan, even after a reload.
export async function readPlanChoices(project: string, plan: string, signal: AbortSignal) {
  let page = 1
  while (!signal.aborted) {
    const { items, pagination } = await readHistory(project, page)
    for (const brief of items) {
      if (signal.aborted) return []
      if (brief.scope !== 'plan') continue
      const { job } = await readProgress(project, brief.id, 0, signal)
      if (job.results.some(r => r.kind === 'plan' && r.id === plan)) {
        return job.results.filter(r => r.kind === 'suggestion' && r.revision_id === null)
      }
    }
    if (++page > pagination.total_pages) break
  }
  return []
}
