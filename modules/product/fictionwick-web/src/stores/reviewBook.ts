import type { Pin } from './passagePins'
import { isDiscussion, type SentBatch, type SentItem, type Reference } from './groupReceipts'
import { validReferences, type Inspiration } from './inspirations'
import type { Project } from '../types/workspace'

export type NoteRow = { id: string; note: string; skip: boolean; own?: Inspiration[]; fileIds?: string[] }
export type ChapterReview = {
  unsent?: string
  fileIds?: string[]
  pins?: Pin[]
  notes?: NoteRow[]
  common?: Inspiration[]
  shared?: { text: string; ids: string[] }
  view?: 'queue' | 'review' | 'folded'
}
export type ReviewBook = {
  chapters: Record<string, ChapterReview>
  active?: string
  batches: SentBatch[]
}
export const emptyReviews: ReviewBook = { chapters: {}, batches: [] }

function validPin(pin: Pin) {
  return pin && typeof pin.id === 'string' && typeof pin.revision === 'string' &&
    Number.isSafeInteger(pin.start) && pin.start >= 0 && Number.isSafeInteger(pin.end) && pin.end > pin.start &&
    (pin.mode === 'edit' || pin.mode === 'discuss' || pin.mode === undefined)
}

function validChapter(data: ChapterReview) {
  return data && typeof data === 'object' &&
    (!data.pins || (Array.isArray(data.pins) && data.pins.every(validPin))) &&
    (!data.notes || (Array.isArray(data.notes) && data.notes.every(row =>
      row && typeof row.id === 'string' && typeof row.note === 'string' && typeof row.skip === 'boolean' &&
      (!row.own || validReferences(row.own))))) &&
    (!data.common || validReferences(data.common)) &&
    (!data.shared || (typeof data.shared.text === 'string' && Array.isArray(data.shared.ids) &&
      data.shared.ids.every(id => typeof id === 'string')))
}

function validSent(row: SentItem) {
  return row && typeof row.id === 'string' && typeof row.excerpt === 'string' &&
    (row.mode === 'edit' || row.mode === 'discuss') && Number.isSafeInteger(row.ordinal) &&
    Array.isArray(row.notes) && row.notes.every(text => typeof text === 'string') &&
    (!row.retry || (typeof row.retry.text === 'string' && validReferences(row.retry.references)))
}
function validReceipt(ref: Reference) {
  return ref && [ref.group, ref.pin, ref.job, ref.message].every(v => typeof v === 'string')
}

export function validReviewBook(value: unknown): value is ReviewBook {
  const data = value as ReviewBook
  return !!data?.chapters && typeof data.chapters === 'object' &&
    Object.values(data.chapters).every(validChapter) && Array.isArray(data.batches) &&
    data.batches.every(batch => batch && typeof batch.project === 'string' && typeof batch.group === 'string' &&
      (batch.spoken === undefined || typeof batch.spoken === 'string') &&
      Array.isArray(batch.items) && batch.items.every(validSent) &&
      (!batch.refs || (Array.isArray(batch.refs) && batch.refs.every(validReceipt))))
}

export function patchChapter(book: ReviewBook, id: string, patch: Partial<ChapterReview>) {
  const old = book.chapters[id]
  const next = { ...old, ...patch }
  if (JSON.stringify(old ?? {}) === JSON.stringify(next)) return book
  const chapters = { ...book.chapters, [id]: next }
  const active = next.pins?.length ? id : book.active === id
    ? Object.keys(chapters).find(key => chapters[key].pins?.length) : book.active
  return { ...book, active, chapters }
}

// A local tick is a preference, never evidence that an edit was applied.
export function reviewState(project: Project, batch: SentBatch | undefined, row: SentItem, receipts: Reference[]) {
  if (row.status) return row.status
  const ref = (batch?.refs ?? receipts).findLast(r => r.pin === row.id)
  if (row.mode === 'discuss') {
    if (row.error) return 'failed'
    if (row.attempts?.at(-1)?.reply !== undefined) return 'answered'
    return ref && isDiscussion(ref) && project.messages.some(m => m.id === ref.message && m.author === 'director')
      ? 'answered' : 'pending'
  }
  const candidate = ref && project.candidates.find(c => c.job_id === ref.job)
  if (candidate?.status === 'accepted') return 'applied'
  if (candidate?.status === 'rejected') return 'kept'
  if (candidate && (candidate.base_id !== project.revision.id || candidate.status !== 'ready' ||
    project.holds?.some(hold => hold.target_id === candidate.id))) return 'changed'
  if (row.error) return 'failed'
  if (!candidate) return 'pending'
  return batch && row.chosen === candidate.id ? 'chosen' : 'ready'
}
