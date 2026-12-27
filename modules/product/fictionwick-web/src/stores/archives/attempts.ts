import type { Annotation, ArchiveRef, Attempt, Batch, FileRef } from '../../types/archives'
import { assignReferences, type Inspiration } from '../inspirations'

export function snapshots(refs: ArchiveRef[]) {
  return refs.filter((ref): ref is Inspiration => !('attachment_id' in ref))
}

export function files(refs: ArchiveRef[]) {
  return refs.filter((ref): ref is FileRef => 'attachment_id' in ref).map(ref => ref.attachment_id)
}

export function encodeRefs(items: Inspiration[] = [], ids: string[] = []): ArchiveRef[] {
  return [...items.map(({id,text,summary,skill,tags}) => ({id,text,summary,skill,tags})),
    ...ids.map(attachment_id => ({attachment_id}))]
}

export function attempt(item: Annotation, batch: Batch): Attempt {
  const { mode, span, instruction, refs, reply, status } = item
  return { mode, span, instruction, refs, reply, status,
    common_instruction: batch.common_instruction, common_refs: mode === 'edit' ? batch.common_refs : [] }
}

export function references(row: Attempt) {
  return assignReferences([{ mode: row.mode, own: snapshots(row.refs) }], snapshots(row.common_refs))[0].references
}
