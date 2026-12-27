import { splicePassages } from '../components/Manuscript/replacements'
import { activeAccess } from '../stores/access'
import type { Job } from '../types/jobs'
import type { Project, Span } from '../types/workspace'
import { uncertain } from '../utils/requests'
import { readHistory, readProgress } from './jobs'
import { startRun } from './projects'
import { readWorkspace } from './workspaces'

export type EditOrder = {
  id: string; span: Span; instruction: string; redo_of?: string
  mode?: 'edit' | 'discuss'; context?: { start: number; end: number }
}
export type EditReply = { id: string; startedAt?: string; question?: string; instruction?: string; job?: string; message?: string; candidate?: string; text?: string; error?: string }

function issue(reason: string | null, fallback: string) {
  return reason && !/\p{Script=Han}/u.test(reason) ? reason : fallback
}

function sameSpan(a: Span | undefined, b: Span) {
  return a?.revision_id === b.revision_id && a.chapter_id === b.chapter_id &&
    a.start === b.start && a.end === b.end && a.text === b.text
}

// Never retry a POST on timeout. Resolve the original request by its receipt.
async function submit(project: string, order: EditOrder, version: number, signal: AbortSignal) {
  const request = crypto.randomUUID()
  const { span, instruction, redo_of } = order
  try {
    // A question uses the discussion channel only. It never has a write grant.
    if (order.mode === 'discuss') return (await startRun(project, 'chat', instruction, version, request)).job_id
    return (await startRun(project, { span, instruction, redo_of, read_context: order.context }, '', version, request)).job_id
  } catch (error) {
    signal.throwIfAborted()
    if (!uncertain(error)) throw error
    const [found] = (await readHistory(project, 1, request)).items
    if (!found) throw new Error('未能确认本次改写是否受理，请先核对任务记录。')
    return found.id
  }
}

async function waitForEdit(project: string, id: string, order: EditOrder, signal: AbortSignal) {
  let cursor = 0
  let delay = 120
  const limit = Number(import.meta.env.VITE_POLL_MS) || 2000
  while (true) {
    signal.throwIfAborted()
    const page = await readProgress(project, id, cursor, signal)
    const { job } = page
    if (job.mode !== 'demo' || job.scope !== (order.mode ?? 'edit') ||
      (job.scope === 'edit' && (job.chapter_ids.length !== 1 || job.chapter_ids[0] !== order.span.chapter_id))) {
      throw new Error('任务与本次选段要求不符，请核对任务记录。')
    }
    if (job.status !== 'running') return job
    cursor = Math.max(cursor, page.next_after)
    await new Promise(resolve => window.setTimeout(resolve, delay))
    delay = Math.min(limit, delay * 2)
  }
}

function readDiscussion(project: Project, job: Job, id: string): EditReply {
  // The production worker can return only the director's message. Match its
  // ID in this job's workspace, never infer an answer from transcript order.
  const ids = new Set(job.results.filter(r => r.kind === 'message' && r.id).map(r => r.id))
  const messages = project.messages.filter(m => ids.has(m.id))
  const answers = messages.filter(m => m.author === 'director')
  if (!['completed', 'ready'].includes(job.status) || answers.length !== 1 || !answers[0].text.trim()) {
    return { id, job: job.id, error: issue(job.reason, 'No reply received. Check the task history.') }
  }
  return { id, job: job.id, message: answers[0].id, text: answers[0].text,
    question: messages.find(m => m.author === 'author')?.id }
}

async function readEdit(project: Project, job: Job, order: EditOrder, body: string): Promise<EditReply> {
  const { id, span } = order
  const error = (message: string) => ({ id, job: job.id, error: message })
  if (job.status !== 'ready') return error(issue(job.reason, 'Rewrite incomplete. Check the task history.'))
  const candidate = project.candidates.find(c => c.job_id === job.id)
  if (!candidate || candidate.status !== 'ready' || candidate.parent_candidate_id || candidate.scope ||
      candidate.base_id !== span.revision_id || !sameSpan(candidate.span, span) ||
      !job.results.some(r => r.kind === 'candidate' && r.id === candidate.id && r.revision_id === candidate.revision_id)) {
    return error('This revision does not match your selection and cannot be accepted.')
  }
  if (project.holds?.some(h => h.target_id === candidate.id)) return error('The source of this revision has changed. Review it first.')
  const branch = (await readWorkspace(project.id, candidate.revision_id)).project?.revision
  const after = branch?.chapters.find(ch => ch.id === span.chapter_id)?.body
  if (branch?.parent_id !== span.revision_id || after === undefined) return error('The draft has changed. Check the proposed revision again.')
  // Only the immutable original coordinates identify a replacement. In particular
  // a deletion has no change excerpt and a repeated phrase may occur elsewhere.
  const text = after.slice(span.start, after.length - (body.length - span.end))
  if (splicePassages(body, [{ ...span, text }]) !== after) return error('This revision extends beyond the selection and cannot be accepted.')
  if (text === span.text) return error('No changes were made. Try a different instruction.')
  return { id, job: job.id, candidate: candidate.id, instruction: job.edit_instruction ?? undefined, text, message: job.results.find(r => r.kind === 'message')?.id }
}

export async function reopenReply(project: Project, id: string, span: Span, jobId: string, signal: AbortSignal) {
  const { job } = await readProgress(project.id, jobId, 0, signal)
  signal.throwIfAborted()
  const chapter = project.revision.chapters.find(c => c.id === span.chapter_id)
  if (!chapter || job.scope !== 'edit' || job.mode !== 'demo' || project.revision.id !== span.revision_id) {
    throw new Error('底稿已变化，请重新核对。')
  }
  return readEdit(project, job, { id, span, instruction: '' }, chapter.body)
}

// One author action, independent demo jobs. The project permits one active
// task at a time. Advance the workspace version only on the same manuscript.
export async function requestEdits(projectId: string, orders: EditOrder[], signal: AbortSignal,
  onReply: (reply: EditReply) => void): Promise<void> {
  const owner = activeAccess()
  if (owner) signal = AbortSignal.any([signal, owner.controller.signal])
  signal.throwIfAborted()
  const items = structuredClone(orders).sort((a, b) => a.span.start - b.span.start)
  if (!items.length || new Set(items.map(item => item.id)).size !== items.length) {
    throw new Error('请检查待改清单。')
  }
  const { chapter_id, revision_id } = items[0].span
  let workspace = await readWorkspace(projectId)
  const source = workspace.project?.revision
  const body = source?.chapters.find(ch => ch.id === chapter_id)?.body
  if (source?.id !== revision_id || body === undefined ||
      items.some(({ span, instruction }) => !instruction.trim() || !span.text.trim() ||
        span.chapter_id !== chapter_id || span.revision_id !== revision_id ||
        body.slice(span.start, span.end) !== span.text) ||
      splicePassages(body, items.map(item => item.span)) !== body) {
    throw new Error('请核对原文、修改意见和选段范围后再一起发送。')
  }
  // Resolve the questions together, preserving reading order within each kind.
  // No question expands any edit range or changes the author's instructions.
  for (const item of items.sort((a,b) => Number(b.mode === 'discuss') - Number(a.mode === 'discuss'))) {
    signal.throwIfAborted()
    const id = await submit(projectId, item, workspace.version, signal)
    const job = await waitForEdit(projectId, id, item, signal)
    signal.throwIfAborted()
    workspace = await readWorkspace(projectId)
    signal.throwIfAborted()
    const project = workspace.project
    if (project?.revision.id !== revision_id ||
        project.revision.chapters.find(ch => ch.id === chapter_id)?.body !== body) {
      throw new Error('底稿已变化，已停止发送，请重新核对。')
    }
    const reply = item.mode === 'discuss' ? readDiscussion(project, job, item.id) : await readEdit(project, job, item, body)
    signal.throwIfAborted()
    onReply({ ...reply, startedAt: job.created_at })
    // A conflict in one passage also puts its child job in "paused".
    // Only an explicit, matching needs_revision result is local to this row.
    if (job.status === 'paused' && project.candidates.some(c => c.job_id === job.id &&
        c.status === 'needs_revision' && c.base_id === revision_id && sameSpan(c.span, item.span))) continue
    if (job.status === 'cancelled' || job.status === 'waiting' || job.status === 'paused') {
      throw new Error('本次改写已暂停发送，请核对任务记录。')
    }
  }
}
