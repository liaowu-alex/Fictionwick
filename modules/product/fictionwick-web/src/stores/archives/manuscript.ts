import type { Annotation, Batch } from '../../types/archives'
import type { Chapter, Project, Span } from '../../types/workspace'
import type { SentBatch } from '../groupReceipts'
import type { ReviewBook } from '../reviewBook'
import { records, saveArchive } from '../archives'
import { withInspirations } from '../inspirations'
import { attempt, files, references, snapshots } from './attempts'

export const manuscriptBatches = (id: string) => records('annotations', id).filter(row => !row.value.candidate_id)

function suggestion(project: Project, item: Annotation) {
  if (item.mode !== 'edit' || item.reply === undefined || item.status !== 'pending') return
  const span = item.span
  const matches = project.candidates.filter(c => !c.scope && !c.parent_candidate_id && c.status === 'ready' &&
    (!item.chosen || item.chosen === c.id) && c.base_id === project.revision.id && c.base_id === span.revision_id &&
    c.span?.chapter_id === span.chapter_id && c.span.revision_id === span.revision_id &&
    c.span.start === span.start && c.span.end === span.end && c.span.text === span.text &&
    !project.holds?.some(h => h.target_id === c.id) &&
    (item.reply === '' ? !c.changes.length : c.changes.some(change =>
      change.span?.start === span.start && change.span?.text === item.reply && change.version_id === c.revision_id)))
  // Two identical rewordings could belong to different jobs. Never infer an approval.
  return matches.length === 1 ? matches[0] : undefined
}

export function resumeManuscript(project: Project) {
  const entries = manuscriptBatches(project.id)
  const book: ReviewBook = { chapters: {}, batches: [] }
  for (const { id: group, value } of entries) {
    const batch: SentBatch = { group, project: project.id, spoken: value.common_instruction, items: [], refs: [] }
    for (const item of [...value.items].sort((a,b) => a.order - b.order)) {
      const { span, id, mode, order: ordinal } = item
      const { start, end, chapter_id, revision_id: revision } = span
      const valid = revision === project.revision.id &&
        project.revision.chapters.find(c => c.id === chapter_id)?.body.slice(start,end) === span.text
      const candidate = valid ? suggestion(project, item) : undefined
      const unsent = item.sent === false
      if (!unsent) {
        const attempts = [...(item.history ?? []), attempt(item, value)]
        const notes = attempts.map(entry => withInspirations(entry.instruction, references(entry)))
        const status = item.status === 'accepted' ? 'applied' : item.status === 'rejected' ? 'kept' :
          !valid || item.status === 'stale' || mode === 'edit' && !candidate ? 'changed' :
          mode === 'discuss' && item.reply !== undefined ? 'answered' : undefined
        batch.items.push({ id, ordinal, mode, excerpt: span.text, notes, attempts, status,
          chosen: candidate?.id === item.chosen ? item.chosen : undefined })
        if (candidate) batch.refs!.push({ group, pin: id, job: candidate.job_id, ordinal, message: '' })
      }
      if (!valid || item.status !== 'pending' || (!candidate && !unsent)) continue
      const chapter = book.chapters[chapter_id] ??= {}
      if (chapter.pins?.some(pin => pin.start < end && start < pin.end)) continue
      chapter.pins = [...(chapter.pins ?? []), { id, mode, revision, start, end }]
      chapter.notes = [...(chapter.notes ?? []), { id, note: item.instruction, own: snapshots(item.refs),
        skip: !unsent, fileIds: files(item.refs) }]
      if (unsent) {
        chapter.unsent = group
        chapter.common = snapshots(value.common_refs)
        chapter.fileIds = files(value.common_refs)
        chapter.shared = value.common_instruction ? { text: value.common_instruction, ids: value.items.map(i => i.id) } : undefined
      } else chapter.view = 'review'
      book.active ??= chapter_id
    }
    if (batch.items.length) book.batches.push(batch)
  }
  // Holds can invalidate a tick without changing the batch or manuscript version.
  const suggestions = book.batches.flatMap(batch => batch.refs?.map(ref => ref.job) ?? [])
  return { book, key: JSON.stringify([project.id, project.revision.id, entries.map(row => [row.id, row.version]), suggestions]) }
}

export function saveManuscript(project: string, id: string, batch: Batch) {
  return saveArchive('annotations', batch, id, project)
}

export function selectSuggestion(project: string, group: string, id: string, chosen?: string) {
  const value = manuscriptBatches(project).find(row => row.id === group)?.value
  if (!value) return
  return saveArchive('annotations', value, group, project, undefined, latest => ({
    ...latest, items: latest.items.map(item => item.id === id ? { ...item, chosen } : item),
  }))
}

export function restoreSuggestion(project: Project, chapter: Chapter, group: string, id: string, span: Span) {
  const value = manuscriptBatches(project.id).find(row => row.id === group)?.value
  const item = value?.items.find(i => i.id === id)
  if (!value || !item || item.span.start !== span.start || item.span.end !== span.end ||
      item.span.chapter_id !== chapter.id || item.span.text !== span.text) return
  const candidate = suggestion(project, item)
  if (!candidate) return
  return { id, job: candidate.job_id, candidate: candidate.id, text: item.reply,
    instruction: item.instruction, references: references(attempt(item, value)) }
}
