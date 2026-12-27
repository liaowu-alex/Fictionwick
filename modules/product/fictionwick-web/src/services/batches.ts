import { checkSourceSize } from '../utils/files'
import type { BatchControl, BatchDetail, BatchEdit, BatchList, BatchReceipt, BatchView, ContinuationQuery,
  CheckRequest, LegacyEntry, LegacyIndex, ReviewAction, ReviewPacket, ReviewReceipt } from '../types/batches'
import { ApiError, client } from './client'

const path = '/batches'

type Page<T> = { items: T[]; pagination: BatchList['pagination'] }

export function listChecks(id: string, page: number, signal: AbortSignal) {
  return client.get<never, Page<CheckRequest>>(path, { params: { view: 'checks', id, page }, signal })
}

export function legacyIndexes(page: number, signal: AbortSignal) {
  return client.get<never, Page<LegacyIndex>>(path, { params: { view: 'legacy_index', page }, signal })
}

export function legacyEntries(index_ref: string, page: number, signal: AbortSignal) {
  return client.get<never, Page<LegacyEntry>>(path, { params: { view: 'legacy_index', index_ref, page }, signal })
}

export function readAssignment(assignment_id: string, signal: AbortSignal) {
  return client.get<never, ReviewPacket>(path, { params: { assignment_id }, signal })
}

export function reviewBatch(id: string, request_id: string, version: number, decision: ReviewAction, signal: AbortSignal) {
  return client.post<never, ReviewReceipt>(path + '/' + encodeURIComponent(id) + '/reviews',
    { request_id, version, decision }, { signal })
}

export function listBatches(project_id?: string, page = 1, request_id?: string, signal?: AbortSignal) {
  return client.get<never, BatchList>(path, { params: { project_id, page, request_id }, signal })
}

export async function readBatch(project_id: string | undefined, id: string, signal: AbortSignal, claim_id?: string) {
  const doc = await client.get<never, BatchDetail>(path, { params: { project_id, id, claim_id }, signal })
  if (doc.batch_id !== id) throw new Error('批次有变化，请重新读取。')
  return doc
}

export async function previewContinuation(project_id: string, doc: BatchDetail, query: ContinuationQuery, signal: AbortSignal) {
  const next = await client.get<never, BatchDetail>(path, {
    params: { project_id, id: doc.batch_id, ...query }, paramsSerializer: { indexes: null }, signal,
  })
  const ticket = next.continuation
  if (next.batch_id !== doc.batch_id || next.version !== doc.version || next.state !== 'usable' ||
      !ticket?.continuation_id || ticket.purpose !== query.purpose || ticket.cap_cny !== query.cap_cny ||
      !!ticket.summary !== !!query.roles.length || !ticket.recipients.length ||
      (query.roles.length && (ticket.recipients.length !== query.roles.length ||
        !query.roles.every(role => ticket.recipients.some(r => r.role === role)))) ||
      ticket.chapter_id !== (query.purpose === 'write' ? query.next_chapter_id : null) ||
      (query.purpose === 'start_continuation' && (ticket.proposal?.plan.id !== query.plan_id ||
        ticket.proposal.style_id !== query.style_id || ticket.proposal.after_id !== query.after_id))) {
    throw new ApiError('私稿或本次交接有变化，请重新核对。', 'CONFLICT')
  }
  return ticket
}

export function editBatch(project_id: string | undefined, request_id: string, command: BatchEdit, signal: AbortSignal) {
  const body = { request_id, ...(project_id ? { project_id, scope: 'private' } : { scope: 'public' }), command }
  if (command.kind === 'register' || command.kind === 'replace') checkSourceSize(body)
  return client.post<never, BatchReceipt>(path, body, { signal })
}

export function controlBatch(id: string, request_id: string, command: BatchControl, signal: AbortSignal) {
  return client.post<never, Pick<BatchView, 'batch_id' | 'version' | 'state'> & { run_id: string | null }>(
    path + '/' + encodeURIComponent(id) + '/runs', { request_id, ...command }, { signal })
}
