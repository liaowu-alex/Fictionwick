import { client } from './client'
import { commissionScope } from '../types/liveCommission'
import type { FillRequest, FullRequest, Job, Status } from '../types/jobs'
import type { CandidateRequest, ReviewRequest } from '../types/review'
import type { AnalysisRequest } from '../types/feedback'
import type { Span } from '../types/workspace'

export interface WriteChapter {
  chapter_id: string
  method: 'draft' | 'continue'
  delegate?: { plan_id: string; reason: string }
  redo_of?: string
}

export interface EditSelection {
  read_context?: { start: number; end: number }
  span: Span
  instruction: string
  issue_id?: string
  redo_of?: string
}

interface Extraction {
  source_id: string
  permit_id: string
}

export interface PrivateRun {
  action: { kind: 'chat' | 'plan'; input: string }
    | { kind: 'start_continuation'; plan_id: string; style_id: string; after_id: string; confirm_add: true }
    | { kind: 'write'; chapter_id: string; method: 'draft' | 'continue' }
  continuation_id?: string
  config_version: number
  cap_cny?: string
  summary_confirmed: boolean
}

// A paused job can only continue under its original approval. Keep the opaque
// reference and grant separate from both the author's input and the preview.
export function privateApproval(run: PrivateRun) {
  const { action, continuation_id, config_version, cap_cny, summary_confirmed } = run
  const scope = action.kind === 'chat' ? 'discuss' : action.kind === 'plan' ? 'plan' : 'chapter'
  return { continuation_id, grant: { scope, confirm_live: false,
    ...(continuation_id && { config_version, cap_cny, summary_confirmed }) } }
}

export async function resumePrivate(job: Job, version: number, request_id: string, original: ReturnType<typeof privateApproval>) {
  if (!original.continuation_id || original.grant.scope !== job.scope || job.mode !== 'demo') {
    throw new Error('请重新核对原任务和确认单。')
  }
  const ack = await client.post<never, { job_id: string; status: Status }>('/jobs', {
    id: job.id, version, request_id, action: 'resume', mode: 'demo', ...original,
  })
  if (ack.job_id !== job.id) throw new Error('回执与原任务不符，请重查进度。')
  return ack
}

export type RunKind = AnalysisRequest | FullRequest | FillRequest | Extraction | 'chat' | 'plan' | WriteChapter | EditSelection | ReviewRequest | CandidateRequest | PrivateRun

export function stylePermission(delegate?: WriteChapter['delegate']) {
  return delegate ? [{ operation: 'select_style', target_id: delegate.plan_id, reason: delegate.reason }] : undefined
}

export function fillGrant({ fill_selection, live }: FillRequest) {
  return {
    scope: 'fill', fill_selection, confirm_live: !!live,
    ...(live ? { ...live, send: ['idea', 'draft', 'decisions'] } : {}),
  }
}

export function fullGrant(methods: boolean, live?: FillRequest['live'], config_version?: number) {
  const send = [...commissionScope]
  if (methods) send.push('methods')
  return { scope: 'full', confirm_live: !!live, config_version, ...live, send: methods || live ? send : undefined }
}

export function startRun(project: string, kind: RunKind, input: string, version: number, request_id: string, attachmentIds?: string[]) {
  if (typeof kind === 'object') {
    if ('candidate_action' in kind) {
      const { candidate_action: action, config_version } = kind
      const scope = action.kind === 'edit_candidate' ? 'edit' : action.kind === 'dependency_review' ? 'discuss' : 'review'
      return client.post<never, { job_id: string }>('/projects/' + encodeURIComponent(project) + '/runs', {
        version, request_id, mode: 'demo', action,
        grant: { scope, config_version, confirm_live: false, ...(scope === 'edit' && { confirm_candidate_edit: true }) },
      })
    }
    if ('action' in kind) {
      return client.post<never, { job_id: string }>('/projects/' + encodeURIComponent(project) + '/runs', {
        version, request_id, mode: 'demo', action: kind.action, ...privateApproval(kind),
      })
    }
    if ('observation_id' in kind) {
      const { observation_id, comparison, redo_of, live } = kind
      const send = ['metrics']
      if (comparison?.some(row => row.materials.includes('summary'))) send.push('draft')
      if (comparison?.some(row => row.materials.includes('reactions'))) send.push('reactions')
      return client.post<never, { job_id: string }>('/projects/' + encodeURIComponent(project) + '/runs', {
        version, request_id, mode: live ? 'live' : 'demo', action: { kind: 'analysis', observation_id }, redo_of,
        grant: { scope: 'analysis', confirm_live: !!live, ...live, send, comparison },
      })
    }
    if ('full' in kind) {
      return client.post<never, { job_id: string }>('/jobs', {
        version, request_id, project_id: project, action: 'start', input, redo_of: kind.redo_of,
        mode: kind.live ? 'live' : 'demo', grant: fullGrant(kind.methods, kind.live, kind.config_version),
      })
    }
    if ('fill_selection' in kind) {
      return client.post<never, { job_id: string }>('/jobs', {
        version, request_id, project_id: project, action: 'start',
        mode: kind.live ? 'live' : 'demo', grant: fillGrant(kind),
      })
    }
    if ('permit_id' in kind) {
      return client.post<never, { job_id: string }>('/projects/' + encodeURIComponent(project) + '/runs', {
        version, request_id, mode: 'demo', action: { kind: 'extract', ...kind },
        grant: { scope: 'extract', confirm_live: false },
      })
    }
    if ('reader_ids' in kind) {
      const { redo_of, config_version, ...reading } = kind
      return client.post<never, { job_id: string }>('/projects/' + encodeURIComponent(project) + '/runs', {
        version, request_id, mode: 'demo', action: { kind: 'review', ...reading }, redo_of,
        grant: { scope: 'review', config_version, confirm_live: false },
      })
    }
    if ('span' in kind) {
      const { span, instruction, issue_id, redo_of, read_context } = kind
      return client.post<never, { job_id: string }>('/projects/' + encodeURIComponent(project) + '/runs', {
        version, request_id, mode: 'demo', action: { kind: 'edit', span, instruction, issue_id, read_context }, redo_of,
        grant: { scope: 'edit', confirm_live: false },
      })
    }
    const { delegate, redo_of, ...chapter } = kind
    return client.post<never, { job_id: string }>('/projects/' + encodeURIComponent(project) + '/runs', {
      version, request_id, mode: 'demo', action: { kind: 'write', ...chapter }, redo_of,
      grant: { scope: 'chapter', confirm_live: false, permissions: stylePermission(delegate) },
    })
  }
  return client.post<never, { job_id: string }>('/projects/' + encodeURIComponent(project) + '/runs', {
    version, request_id, mode: 'demo', action: { kind, input, ...(attachmentIds?.length ? { attachment_ids: attachmentIds } : {}) },
    grant: { scope: kind === 'chat' ? 'discuss' : 'plan', confirm_live: false },
  })
}
