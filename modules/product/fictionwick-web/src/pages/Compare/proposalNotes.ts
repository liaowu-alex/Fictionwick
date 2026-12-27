import { archiveSync } from '../../stores/archives'
import { batchVersion, resumeBatch } from './archiveBatch'
import { useEffect, useMemo, useState } from 'react'
import { scoped } from '../../stores/access'
import { draftsFor } from '../../stores/drafts'
import { useReviewStore } from '../../stores/useReviewStore'
import { validReferences, type Inspiration } from '../../stores/inspirations'
import type { Span } from '../../types/workspace'
import { translatePlace, type Replacement } from '../../components/Manuscript/replacements'

export type ProposalMark = Span & {
  id: string; ordinal?: number; mode: 'edit' | 'discuss'; automatic?: boolean; instruction: string; skip?: boolean
  own?: Inspiration[]; fileIds?: string[]
  redo?: { instruction: string; references: Inspiration[] }
  original?: Span; context?: { start: number; end: number }
  replies?: { instruction: string; text: string; at: number; tags: string[]; skills?: string[]; references?: Inspiration[]; error?: string
    fileIds?: string[]; commonFiles?: string[]; commonInstruction?: string }[]
  references?: Inspiration[]
  status?: 'applied' | 'kept' | 'expired'
}
export type Annotations = {
  fileIds?: string[]; batchId?: string
  queue?: boolean; reviewId?: string
  common?: Inspiration[]
  rows: ProposalMark[]; shared?: { text: string; ids: string[] }
  history: ProposalBatch[]
}

export type ProposalBatch = { fileIds?: string[]; rows: ProposalMark[]; spoken?: string; pending?: boolean; common?: Inspiration[] }
type Archive = { candidate: string; revision: string; outcome: 'accept' | 'reject'; batches: ProposalBatch[] }
const empty: Annotations = { rows: [], history: [] }
const emptyArchive: Archive[] = []

// Only an untouched, exactly matching passage may be moved. Never search by quote.
export function moveMarks(rows: ProposalMark[], chapter: string, result: string, edit: Replacement, taken?: string) {
  return rows.map(row => {
    if (row.chapter_id !== chapter || row.status) return row
    if (row.id === taken) return { ...row, status: 'applied' as const }
    const next = translatePlace(row, [edit])
    if (!next || result.slice(next.start, next.end) !== row.text) return { ...row, status: 'expired' as const }
    const original = row.original && translatePlace(row.original, [edit])
    return { ...row, ...next, original: row.original && original && { ...row.original, ...original },
      context: row.context && translatePlace(row.context, [edit]) }
  })
}

// Never restore a malformed order or silently drop its instructions.
function strings(values: unknown) {
  return Array.isArray(values) && values.every(value => typeof value === 'string')
}
function validSpan(span: Span) {
  return typeof span?.revision_id === 'string' && typeof span.chapter_id === 'string' &&
    Number.isInteger(span.start) && span.start >= 0 && typeof span.text === 'string' &&
    !!span.text.trim() && span.end === span.start + span.text.length
}
function validRows(rows: ProposalMark[]) {
  return Array.isArray(rows) && rows.every(row => validSpan(row) && typeof row.id === 'string' &&
    (row.mode === 'discuss' || row.mode === 'edit') && typeof row.instruction === 'string' &&
    (row.status === undefined || ['applied', 'kept', 'expired'].includes(row.status)) &&
    (row.original === undefined || validSpan(row.original) && row.original.chapter_id === row.chapter_id &&
      row.original.revision_id === row.revision_id) &&
    (row.context === undefined || Number.isInteger(row.context?.start) && Number.isInteger(row.context.end) &&
      row.context.start >= 0 && row.context.end > row.context.start) &&
    (row.own === undefined || validReferences(row.own)) &&
    (row.references === undefined || validReferences(row.references)) &&
    (row.redo === undefined || typeof row.redo?.instruction === 'string' && validReferences(row.redo.references)) &&
    (row.replies === undefined || Array.isArray(row.replies) && !!row.replies.length && row.replies.every(reply =>
      typeof reply?.instruction === 'string' && typeof reply.text === 'string' && Number.isFinite(reply.at) &&
      Number.isFinite(new Date(reply.at).valueOf()) && strings(reply.tags) &&
      (reply.error == null || typeof reply.error === 'string') &&
      (reply.skills === undefined || strings(reply.skills)) &&
      (reply.references === undefined || validReferences(reply.references)))))
}
function validBatches(batches: ProposalBatch[]) {
  return Array.isArray(batches) && batches.every(batch => validRows(batch?.rows) &&
    (batch.common === undefined || validReferences(batch.common)) &&
    (batch.pending === undefined || typeof batch.pending === 'boolean') &&
    (batch.spoken === undefined || typeof batch.spoken === 'string'))
}
function validNotes(value: unknown): value is Annotations {
  const data = value as Annotations
  return validRows(data?.rows) && validBatches(data.history) &&
    (data.common === undefined || validReferences(data.common)) &&
    (data.shared === undefined || typeof data.shared?.text === 'string' && strings(data.shared.ids)) &&
    (data.queue === undefined || typeof data.queue === 'boolean') &&
    (data.reviewId === undefined || typeof data.reviewId === 'string')
}
function validArchive(value: unknown): value is Archive[] {
  return Array.isArray(value) && value.every(item => typeof item?.candidate === 'string' &&
    typeof item.revision === 'string' && (item.outcome === 'accept' || item.outcome === 'reject') && validBatches(item.batches))
}

export function useProposalArchive(project: string) {
  return useReviewStore('proposal-archive:' + project, emptyArchive, validArchive)
}

export function useProposalNotes(project: string, candidate: string, revision: string, ready: boolean) {
  const key = ['proposal-notes', project, candidate, revision].join(':')
  const synced = useMemo(() => archiveSync && ready ? resumeBatch(project, candidate, revision) : empty,
    [project, candidate, revision, ready])
  const base = useMemo(() => archiveSync ? batchVersion(project,candidate,revision) : '', [project,candidate,revision])
  const notes = useReviewStore(archiveSync ? 'synced:' + base + ':' + key : key, synced, validNotes)
  const archive = useProposalArchive(project)
  const { loaded, update, read } = notes
  // Only the prior encrypted vault proves ownership. Never claim unscoped
  // legacy rows from a browser which could have several authors.
  const [checked, markChecked] = useState('')
  const check = scoped && !archiveSync && ready && checked !== key && notes.value === empty && !notes.unavailable &&
    !archive.value.some(item => item.candidate === candidate && item.revision === revision)
  useEffect(() => {
    if (!loaded || !archive.loaded || !check) return
    let current = true
    void draftsFor(key).then(({ copies }) => {
      if (!current || read() !== empty) return
      const saved = copies.find(c => c.project_id === key && c.base_id === revision && c.chapter.id === 'notes')
      if (!saved) return
      const data: unknown = JSON.parse(saved.chapter.body)
      if (validNotes(data) && data.rows.every(row => row.revision_id === revision)) update(data)
    }).catch(() => { /* Leave unreadable legacy drafts untouched. */ })
      .finally(() => { if (current) markChecked(key) })
    return () => { current = false }
  }, [archive.loaded, check, key, loaded, read, revision, update])

  function complete(outcome: Archive['outcome']) {
    if (archiveSync) {
      notes.clear()
      return
    }
    // Retain the snapshot at confirmation. The acknowledged revision can
    // unmount its candidate before save() resumes this callback.
    const { rows, shared, history, common } = notes.value
    const batches = [...history]
    if (rows.length) batches.push({ rows, spoken: shared?.text, pending: true, common, fileIds: notes.value.fileIds })
    if (batches.length) {
      archive.update(previous => [
        ...previous.filter(item => item.candidate !== candidate || item.revision !== revision),
        { candidate, revision, outcome, batches },
      ])
    }
    if (!archive.unavailable) notes.clear()
  }
  return { ...notes, complete, loaded: loaded && !check && archive.loaded,
    unavailable: notes.unavailable || archive.unavailable }
}
