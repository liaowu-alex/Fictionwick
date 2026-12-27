import { records, saveArchive } from '../../stores/archives'
import { attempt, encodeRefs, files, references, snapshots } from '../../stores/archives/attempts'
import type { Attempt, Batch } from '../../types/archives'
import type { Chapter } from '../../types/workspace'
import type { Annotations, ProposalMark } from './proposalNotes'

export function savedBatches(project: string, candidate: string, revision: string) {
  return records('annotations', project).filter(({ value }) =>
    value.candidate_id === candidate && value.revision_id === revision)
}

// A journal for a previous archive version must never displace a later device's work.
export function batchVersion(project: string, candidate: string, revision: string) {
  return JSON.stringify(savedBatches(project, candidate, revision).map(({ id, version }) => [id, version]))
}

function exchange(row: Attempt) {
  const refs = references(row)
  return { instruction: row.instruction, text: row.reply ?? '', references: refs, tags: refs.flatMap(r => r.tags),
    error: row.reply === undefined ? '暂时没有收到答复，请重新核对。' : undefined,
    fileIds: files(row.refs), commonFiles: files(row.common_refs), commonInstruction: row.common_instruction,
    at: 0 }
}

export function decodeBatch(batch: Batch) {
  const common = snapshots(batch.common_refs)
  const rows = [...batch.items].sort((a,b) => a.order - b.order).map((item): ProposalMark => {
    const current = attempt(item, batch)
    return {
      ...item.span, id: item.id, mode: item.mode, ordinal: item.order, instruction: item.instruction,
      status: item.status === 'accepted' ? 'applied' : item.status === 'rejected' ? 'kept' :
        item.status === 'stale' ? 'expired' : undefined,
      own: snapshots(item.refs), references: references(current), fileIds: files(item.refs),
      replies: item.sent === false ? undefined : [...(item.history ?? []), current].map(exchange),
    }
  })
  return { common, rows, spoken: batch.common_instruction, fileIds: files(batch.common_refs) }
}

export function resumeBatch(project: string, candidate: string, revision: string): Annotations {
  const saved = savedBatches(project, candidate, revision).filter(row => !row.value.closed)
  const current = saved.findLast(entry => entry.value.items.some(item => item.status === 'pending'))
  const history = saved.filter(row => row !== current).map(row => decodeBatch(row.value))
  if (!current) return { rows: [], history }
  const { common, rows, spoken, fileIds } = decodeBatch(current.value)
  return { rows, history, queue: false, common, batchId: current.id, fileIds,
    shared: spoken ? { text: spoken, ids: rows.map(row => row.id) } : undefined }
}

export function saveBatch(project: string, candidate: string, revision: string, chapters: Chapter[], value: Annotations) {
  if (!value.batchId) return
  const saved = records('annotations', project).find(row => row.id === value.batchId)?.value
  if (saved?.closed) return
  const items = value.rows.map((row,index): Batch['items'][number] => {
    const { chapter_id, revision_id, start, end, text } = row
    const reply = row.replies?.at(-1)
    const original = saved?.items.find(item => item.id === row.id)
    const history = [...(original?.history ?? [])]
    const redo = saved && original && original.sent !== false && (row.replies?.length ?? 0) > history.length + 1
    if (redo) history.push(attempt(original, saved))
    const refs = original && original.sent !== false && !redo ? original.refs :
      encodeRefs(reply?.references?.filter(r => r.scope !== 'batch') ?? row.own, row.fileIds)
    return {
      id: row.id, order: row.ordinal ?? index + 1, mode: row.mode, span: { chapter_id, revision_id, start, end, text },
      instruction: reply?.instruction ?? row.instruction, reply: reply?.error ? undefined : reply?.text,
      sent: reply ? undefined : false, history: history.length ? history : undefined, refs,
      status: row.status === 'applied' ? 'accepted' : row.status === 'kept' ? 'rejected' :
        row.status === 'expired' ? 'stale' : 'pending',
    }
  })
  if (!items.length) return
  return saveArchive('annotations', {
    candidate_id: candidate, revision_id: revision, chapters: chapters.map(({id, body}) => ({id, body})),
    common_instruction: value.shared?.text ?? '',
    common_refs: saved?.items.some(item => item.sent !== false) ? saved.common_refs : encodeRefs(value.common, value.fileIds),
    items,
  },value.batchId,project)
}
