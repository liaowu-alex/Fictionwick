import { useCallback, useMemo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useReviewStore } from '../stores/useReviewStore'
import { archiveSync } from '../stores/archives'
import { resumeManuscript } from '../stores/archives/manuscript'
import { emptyReviews, patchChapter, validReviewBook, type ChapterReview } from '../stores/reviewBook'
import { notes } from '../utils/requests'
import { draftsFor, forgetDraft, keep_draft, type LocalDraft } from '../stores/drafts'
import { createPinSession } from '../stores/pinSession'
import { pinStore, bodySignature } from '../stores/passagePins'
import { saveChapters, stageChapter } from './chapterEdits'
import { useWorkspace } from '../stores/workspace'
import type { SentBatch } from '../stores/groupReceipts'
import type { Chapter } from '../types/workspace'

const empty = { id: '', title: 'Chapter 1', body: '' }

export function useDraft() {
  const { data: { project }, save, looseSheet, guest } = useWorkspace()
  const temporary = !!guest
  const firstDraft = !project ? guest?.trial.chapter : undefined
  const revision = project?.revision
  const projectId = project?.id ?? ''
  const base = revision?.id ?? ''
  const remote = useMemo(() => archiveSync && project && !temporary ? resumeManuscript(project) : undefined,
    [project, temporary])
  const [initialReviewKey] = useState(remote?.key)
  const reviewKey = remote ? 'synced-manuscript:' + (initialReviewKey ?? remote.key) : 'manuscript:' + projectId
  const reviews = useReviewStore(!temporary && projectId ? reviewKey : '', remote?.book ?? emptyReviews, validReviewBook)
  const { read, update } = reviews
  const saveReview = useCallback((id: string, patch: Partial<ChapterReview>) => {
    update(book => patchChapter(book, id, patch))
  }, [update])
  const setSentBatches = useCallback((action: (old: SentBatch[]) => SentBatch[]) => {
    update(book => {
      const batches = action(book.batches)
      return batches === book.batches ? book : { ...book, batches }
    })
  }, [update])
  const pinSession = useMemo(() => createPinSession((project, chapter, guest) => {
    const pins = pinStore(project, chapter, guest)
    if (guest || project !== projectId) return pins
    return {
      read() {
        const restored = read().chapters[chapter]?.pins
        // The preference may be newer after a direct single-passage acceptance.
        const current = archiveSync ? [] : pins.read()
        return current.length ? current : restored ?? []
      },
      write(next) {
        saveReview(chapter, { pins: next })
        if (!archiveSync) pins.write(next)
      },
    }
  }, bodySignature), [read, saveReview, projectId])
  const [markNotice, setMarkNotice] = useState('')
  useEffect(() => {
    if (!markNotice) return
    const timer = window.setTimeout(() => setMarkNotice(''), 4000)
    return () => window.clearTimeout(timer)
  }, [markNotice])
  const [selected, select] = useState('')
  const id = selected || reviews.value.active || revision?.chapters[0].id || ''
  const saved = revision?.chapters.find(c => c.id === id) ?? revision?.chapters[0] ?? empty
  // The first item is also the open chapter in the single-page editor. Each
  // additional chapter owns the same independent, recoverable local copy.
  const [edits, setEdits] = useState<LocalDraft[]>([])
  const edit = edits[0]
  const [draftBase, setDraftBase] = useState(base)
  const [copies, setCopies] = useState<LocalDraft[]>([])
  const [unavailable, warn] = useState(false)
  const [failed, setFailed] = useState(false)
  const original = useRef<LocalDraft | null>(null)
  const writing = useRef(Promise.resolve())
  const submitting = useRef(false)
  const [saving, setSaving] = useState(false)
  const conflict = edit !== undefined && (draftBase !== base || edit.chapter.id !== saved.id)
  const chapter = firstDraft ?? (edit && !conflict ? edit.chapter : saved)
  const [firstSheet] = useState(() => !temporary && projectId && revision?.initial_placeholder && notes(projectId).get('firstSheet'))
  const [receiving, setReceiving] = useState(!!firstSheet)
  // save() captures the workspace version. After an acknowledged chapter,
  // only the next committed render can supply the correct version for the next PUT.
  const latest = useRef({ save, base, edits, discard, active: true })
  useLayoutEffect(() => {
    latest.current = { save, base, edits, discard, active: true }
    return () => { latest.current.active = false }
  })
  const pending = edits.length > 0
  useEffect(() => {
    if (!pending) return
    function warnOnExit(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warnOnExit)
    return () => window.removeEventListener('beforeunload', warnOnExit)
  }, [pending])
  useLayoutEffect(() => {
    if (temporary || projectId) return
    looseSheet.current = edit?.id ?? ''
    return () => { looseSheet.current = '' }
  }, [looseSheet, edit?.id, projectId, temporary])

  useEffect(() => {
    if (!firstSheet || !projectId || !receiving) return
    let current = true
    const book = notes(projectId)
    void draftsFor('').then(({ copies }) => {
      if (!current) return
      setReceiving(false)
      const sheet = copies.find(copy => copy.id === firstSheet && copy.project_id === '')
      if (!sheet) {
        book.set('firstSheet', '')
        return
      }
      const copy = { ...sheet, project_id: projectId, base_id: base, chapter: { ...sheet.chapter, id: saved.id } }
      // Keep the same copy ID so the durable write moves it out of the
      // unassigned drafts. A subsequent edit must win over this initial write.
      setEdits(previous => previous.length ? previous : [copy])
      setDraftBase(base)
      writing.current = keep_draft(projectId, base, copy.chapter, copy.id)
        .then(() => book.set('firstSheet', ''))
        .catch(() => warn(true))
    })
    return () => { current = false }
  }, [firstSheet, projectId, base, saved.id, receiving])

  useEffect(() => {
    if (temporary) return
    let active = true
    void draftsFor(projectId).then(({ copies, unavailable }) => {
      if (active) {
        setCopies(copies)
        if (unavailable) warn(true)
      }
    })
    return () => { active = false }
  }, [projectId, temporary])

  function change(next: Chapter) {
    if (conflict || submitting.current || project?.readonly) return
    // The temporary chapter and the loose first sheet both belong to this tab.
    if (guest) return guest.changeChapter(next)
    const previous = edits.find(d => d.chapter.id === next.id)
    const source = revision?.chapters.find(c => c.id === next.id)
    if (revision && !source) return
    if (source && source.title === next.title && source.body === next.body && original.current?.chapter.id !== next.id) {
      if (previous) void discard(previous)
      return
    }
    if (!edit && source && source.id !== saved.id) select(source.id)
    const copy = { project_id: projectId, base_id: base, chapter: next, id: previous?.id ?? crypto.randomUUID() }
    setDraftBase(base)
    setEdits(current => stageChapter(current, copy))
    setFailed(false)
    writing.current = keep_draft(projectId, base, next, copy.id).catch(() => warn(true))
  }

  async function discard(copy: LocalDraft, committed = false) {
    if (submitting.current && !committed) return
    const recovered = original.current?.chapter.id === copy.chapter.id && edits.includes(copy) ? original.current : null
    setCopies(current => current.filter(d => d.id !== copy.id))
    if (edits.includes(copy)) {
      if (recovered) original.current = null
      if (copy === edit && edits.length > 1) select(edits[1].chapter.id)
      setEdits(current => current.filter(d => d !== copy))
      setFailed(false)
    }
    try {
      await Promise.all([forgetDraft(copy), recovered && forgetDraft(recovered)])
    } catch {
      warn(true)
    }
  }

  async function discardAll() {
    await Promise.all(edits.map(copy => discard(copy)))
  }

  async function submit(onSaved?: (revisionId: string) => void) {
    if (guest) return firstDraft?.body.trim() ? save({ kind: 'save_chapter', chapter: firstDraft }) : false
    if (!edit || conflict || submitting.current || project?.readonly) return false
    submitting.current = true
    setSaving(true)
    const local = writing.current
    try {
      await local
      const ok = await saveChapters(edits, base, () => writing.current === local ? latest.current : undefined,
        setDraftBase, onSaved)
      if (!ok && writing.current === local) setFailed(true)
      return ok
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  function compare(copy: LocalDraft) {
    // Explicitly starting a comparison does not authorize a write to the current version.
    if (edit && edit.id !== copy.id) return
    select(copy.chapter.id)
    original.current ??= copy
    setDraftBase(base)
    // A comparison explicitly restores one chapter. Other conflicted
    // chapters must each be reviewed before they may use the new baseline.
    setEdits([{ ...copy, id: crypto.randomUUID(), base_id: base }])
    setCopies(current => [...current.filter(d => d.id !== copy.id), ...edits.slice(1)])
    setFailed(false)
  }

  return { chapter, saved, reviews, saveReview, sentBatches: reviews.value.batches, setSentBatches, select, change, submit, dirty: !!edit || !!firstDraft?.body, edit, conflict, firstSheet, receiving,
    copies: copies.filter(copy => !edits.some(d => d.id === copy.id)),
    edits, compare, discard, discardAll, unavailable, failed, saving, pinSession, markNotice, setMarkNotice }
}

export type Draft = ReturnType<typeof useDraft>
