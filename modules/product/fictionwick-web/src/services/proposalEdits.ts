import { client } from './client'
import type { EditOrder, EditReply } from './groupEdits'

// A single read-only preview. No job, receipt, workspace save or automatic retry.
export async function requestProposalEdits(
  projectId: string, candidateId: string, revisionId: string, chapters: { id: string; body: string }[],
  orders: EditOrder[], signal: AbortSignal,
): Promise<EditReply[]> {
  signal.throwIfAborted()
  const items = orders.map(({ id, span, mode, context, instruction, redo_of }) => {
    const { chapter_id, revision_id, start, end, text } = span
    return { id, mode, instruction, redo_of, span: { chapter_id, revision_id, start, end, text },
      context: context && { start: context.start, end: context.end } }
  })
  const selected = new Set(items.map(item => item.span.chapter_id))
  const working = chapters.filter(ch => selected.has(ch.id)).map(({ id, body }) => ({ id, body }))
  const byChapter = new Map(working.map(ch => [ch.id, ch.body]))
  if (!items.length || new Set(items.map(item => item.id)).size !== items.length ||
    byChapter.size !== working.length || items.some(({ span }) => span.revision_id !== revisionId ||
      !span.text.trim() || byChapter.get(span.chapter_id)?.slice(span.start, span.end) !== span.text)) {
    throw new Error('请核对候选正文和选段范围后再发送。')
  }
  const { replies } = await client.post<never, { replies: EditReply[] }>(
    '/projects/' + encodeURIComponent(projectId) + '/proposal-edits',
    { candidate_id: candidateId, revision_id: revisionId, chapters: working, orders: items }, { signal },
  )
  signal.throwIfAborted()
  if (!Array.isArray(replies) || replies.length !== items.length || replies.some((reply, index) =>
    reply?.id !== items[index].id || reply.instruction !== items[index].instruction ||
    (typeof reply.text === 'string') === (typeof reply.error === 'string'))) {
    throw new Error('总监回复与本次选段不符，请重新核对。')
  }
  return replies
}
