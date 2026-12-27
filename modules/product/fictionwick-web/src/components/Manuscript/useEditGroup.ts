import { assignReferences, polishInstruction, splitInspirations, type Inspiration } from '../../stores/inspirations'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useWorkspace } from '../../stores/workspace'
import { archiveSync, flushAnnotations } from '../../stores/archives'
import { manuscriptBatches, restoreSuggestion, saveManuscript, selectSuggestion } from '../../stores/archives/manuscript'
import { attempt, encodeRefs } from '../../stores/archives/attempts'
import { prepare, uploadFiles } from '../../services/attachments'
import { activeAccess } from '../../stores/access'
import { explain } from '../../utils/requests'
import type { Annotation, Batch } from '../../types/archives'
import { reopenReply, type EditOrder, type EditReply } from '../../services/groupEdits'
import { latestReplies, rememberReply, spokenOriginal, type Reference, type SentItem } from '../../stores/groupReceipts'
import type { TrialGroup } from '../../stores/entrance'
import type { Draft } from '../../hooks/useDraft'
import type { Chapter, Project, Span } from '../../types/workspace'
import { splicePassages, type Replacement } from './replacements'
import { planPassages } from '../Conversation/planPassages'
import { withInspirations } from '../Inspiration/Inspiration'
import type { LocalPreview, usePendingEdits } from './PendingEdits'

type Item = TrialGroup['items'][number]
type Suggestion = Item & {
  ordinal: number
  reply?: EditReply
  pending?: boolean
  taken?: boolean
  error?: string
}
type Round = { number: number; id: string; revision: string; source: Chapter; rows: Suggestion[] }
type Field = {
  own?: Inspiration[]
  fileIds?: string[]
  note?: string; skip?: boolean; original?: Span; body?: string; context?: Item['context']
}

function assemble(round: Round): LocalPreview | undefined {
  const ranges: Replacement[] = []
  const ids: string[] = []
  for (const row of round.rows) {
    if (!row.taken) continue
    if (!row.reply?.candidate || row.reply.text === undefined || row.pending) return
    ranges.push({ start: row.start, end: row.end, text: row.reply.text })
    ids.push(row.reply.candidate)
  }
  const chapter = round.source
  const body = ranges.length && splicePassages(chapter.body, ranges)
  if (!body || !body.trim() || body === chapter.body) return
  return { chapter, result: { ...chapter, body }, ranges, group: { ids, revision: round.revision } }
}

export function useEditGroup(project: Project, draft: Draft, edits: ReturnType<typeof usePendingEdits>,
  open: () => void, done: (review: boolean, failed: boolean) => void) {
  const { valid, ready } = edits
  const { guest, busy, editGroup, receiveTrialGroup } = useWorkspace()
  const { chapter } = draft
  const { revision } = project
  const number = revision.chapters.findIndex(c => c.id === chapter.id) + 1
  const [discussed, setDiscussed] = useState<Span>()
  const saved = draft.reviews.value.chapters[chapter.id]
  const [fields, setFields] = useState<Record<string, Field>>(() => Object.fromEntries(
    (guest?.trial.opinions?.rows ?? saved?.notes ?? [])
      .map(({ id, note, skip, own }) => [id, { note, skip, own,
        fileIds: saved?.notes?.find(row => row.id === id)?.fileIds }])))
  const [shared, setShared] = useState(() => guest?.trial.opinions?.shared ?? saved?.shared)
  const [common, setCommon] = useState<Inspiration[]>(() => guest?.trial.opinions?.common ?? saved?.common ?? [])
  const [fileIds, setFiles] = useState<string[]>(() => saved?.fileIds ?? [])
  const unsent = useRef(saved?.unsent)
  const changed = useRef(false)
  const { saveReview, setSentBatches, reviews: { read } } = draft
  useLayoutEffect(() => {
    if (!ready || guest) return
    // A temporarily unmatched draft is not a request to forget its notes.
    const prior = read().chapters[chapter.id]
    if (!valid.length && (!prior || prior.pins?.length)) return
    saveReview(chapter.id, {
      shared: valid.length ? shared : undefined, fileIds: valid.length ? fileIds : undefined,
      common: valid.length && common.length ? common : undefined,
      notes: valid.map(({ id }) => ({
        id, own: fields[id]?.own, fileIds: fields[id]?.fileIds, note: fields[id]?.note ?? '', skip: !!fields[id]?.skip,
      })),
    })
  }, [ready, valid, fields, guest, chapter.id, shared, common, fileIds, saveReview, read])
  const [round, setRound] = useState<Round>()
  const [notice, say] = useState('')
  const [working, wait] = useState(false)
  const active = useRef<AbortController | null>(null)
  const stale = !!round && (round.revision !== revision.id || round.source.id !== chapter.id ||
    round.source.body !== chapter.body || draft.conflict || draft.dirty ||
    (ready && round.rows.some(row => !valid.some(pin => pin.id === row.id && pin.start === row.start && pin.end === row.end))))
  const blocked = !ready || busy || working || draft.conflict || draft.receiving || !!draft.copies.length
  const validRows = valid.map(({ id, start, end, automatic, mode = 'edit' }) => {
    const text = chapter.body.slice(start, end)
    const field = fields[id]
    const same = field?.body === chapter.body
    const original = same && field.original
      ? { ...field.original, revision_id: revision.id }
      : { start, end, text, chapter_id: chapter.id, revision_id: revision.id }
    return { id, start, end, text, mode, automatic, original, own: field?.own, instruction: field?.note ?? '',
      context: same && mode === 'edit' ? field.context : undefined }
  })
  // Freeze the chapter ordinal before filtering the batch or resolving discussions.
  const ordinal = (id: string) => validRows.findIndex(row => row.id === id) + 1
  const spoken = shared?.text.trim() ?? ''
  function writeShared(text: string) {
    changed.current = true
    setShared(text ? { text, ids: validRows.map(row => row.id) } : undefined)
    say('')
  }
  const { items: checked, error: sharedError } = planPassages(validRows, fields, shared)
  const items = assignReferences(checked, common)

  function unsentBatch(base: string): Batch {
    const existing = new Set(read().batches.flatMap(group => group.items.map(item => item.id)))
    const pending = validRows.filter(row => !existing.has(row.id))
    return { revision_id: base, chapters: [{ id: chapter.id, body: chapter.body }],
      common_instruction: shared?.text ?? '', common_refs: encodeRefs(common, fileIds),
      items: pending.map(row => {
        const planned = items.find(item => item.id === row.id) ?? row
        const { id, start, end, text, mode, instruction } = planned
        return { id, order: ordinal(id), mode, instruction, status: 'pending', sent: false,
          refs: encodeRefs(row.own, fields[id]?.fileIds),
          span: { chapter_id: chapter.id, revision_id: base, start, end, text } }
      }) }
  }

  // Only an explicit edit authorizes a PUT. Hydrating pins and opening the
  // review drawer are read-only, even when the stored selection has expired.
  const savePending = useEffectEvent(() => {
    if (!archiveSync || !changed.current || !ready || guest || draft.dirty || draft.conflict || working) return
    changed.current = false
    const value = unsentBatch(revision.id)
    if (!value.items.length) return
    unsent.current ??= crypto.randomUUID()
    saveReview(chapter.id, { unsent: unsent.current })
    void saveManuscript(project.id, unsent.current, value)
  })
  useLayoutEffect(() => { savePending() }, [fields, common, fileIds, shared, valid, ready, draft.dirty, working])
  const restricted = (row: Suggestion) => !!row.reply?.candidate && !working &&
    (!project.candidates.some(c => c.id === row.reply?.candidate && c.status === 'ready') ||
      !!project.holds?.some(h => h.target_id === row.reply?.candidate))
  const unavailable = round?.rows.some(row => row.taken && restricted(row))
  const preview = round && !stale && !unavailable ? assemble(round) : undefined

  useEffect(() => () => { active.current?.abort() }, [])

  function detach(id: string) {
    setRound(old => {
      if (!old?.rows.some(row => row.id === id)) return old
      const rows = old.rows.filter(row => row.id !== id)
      return rows.length ? { ...old, rows } : undefined
    })
  }
  function change(id: string, values: Field & { mode?: Item['mode']; span?: Span }) {
    const { span, mode, ...patch } = values
    const row = validRows.find(item => item.id === id)
    if ((!row && !values.original) || working) return
    if ((span || mode) && !edits.adjust(id, mode, span)) return
    changed.current = true
    if (span || mode) detach(id)
    setFields(old => ({ ...old, [id]: { ...old[id], original: row?.original, body: chapter.body,
      context: span || mode ? undefined : row?.context, ...patch } }))
    say('')
  }

  function patch(id: string, update: (row: Suggestion) => Suggestion) {
    setRound(old => old && ({ ...old, rows: old.rows.map(row => row.id === id ? update(row) : row) }))
  }

  function updateSent(group: string, id: string, patch: Partial<SentItem>, ref?: Reference) {
    setSentBatches(batches => batches.map(batch => batch.group !== group ? batch : {
      ...batch,
      refs: ref ? [...(batch.refs ?? []).filter(other => other.job !== ref.job), ref] : batch.refs,
      items: batch.items.map(row => row.id === id ? { ...row, ...patch } : row),
    }))
    if (ref) rememberReply(project.id, ref)
  }

  async function submit(batch: Item[], retry?: Suggestion, originalText?: string) {
    if (blocked || active.current || !batch.length) return
    say('')
    if (guest) return guest.sendGroup({ common, body: chapter.body, spoken: originalText,
      originalModes: validRows.map(({ id, mode }) => ({ id, mode })),
      deferred: validRows.filter(row => !batch.some(item => item.id === row.id)).map(row => ({ id: row.id, own: row.own, note: row.instruction })),
      items: batch.map(({ id, start, end, text, instruction, mode, context, own, references }) =>
        ({ id, start, end, text, instruction, mode, context, own, references })) })
    const rewrites = batch.filter(item => item.mode === 'edit')
    const questions = batch.filter(item => item.mode === 'discuss')
    const answered: string[] = []
    setDiscussed(undefined)
    if (!editGroup) return
    const owner = new AbortController()
    active.current = owner
    wait(true)
    try {
      let base = revision.id
      if (draft.dirty) {
        let saved: string | undefined
        if (!await draft.submit(id => { saved = id }) || !saved || owner.signal.aborted) {
          say('本章还没保存，意见仍在，请核对后重试。')
          return
        }
        base = saved
      }
      const orders: EditOrder[] = batch.map(({ id, start, end, text, instruction, mode, context, references = [] }) => ({
        id, mode, context, span: { chapter_id: chapter.id, revision_id: base, start, end, text },
        instruction: withInspirations(mode === 'discuss'
          ? '讨论选段 · 第 ' + number + ' 章 · 第 ' + ordinal(id) + ' 处\n「' + text + '」\n' + (instruction.trim() || '这段话哪里可以写得更好？')
          : instruction.trim() || (retry ? '换一种写法' : polishInstruction(references)), references),
        redo_of: retry?.reply?.job,
      }))
      if (archiveSync && !await flushAnnotations(project.id)) {
        say('Resolve unsynced notes first.')
        return
      }
      if (owner.signal.aborted) return
      const savedDraft = archiveSync && manuscriptBatches(project.id).find(row => row.id === unsent.current && row.value.revision_id === base)
      const group = retry && round ? round.id : savedDraft ? savedDraft.id : crypto.randomUUID()
      const stored = archiveSync && manuscriptBatches(project.id).find(row => row.id === group)?.value
      const snapshot = archiveSync ? stored || unsentBatch(base) : undefined
      const replies = new Map<string, EditReply>()
      const sent = batch.map(({ id, mode, text, instruction, references = [] }) => ({
        id, mode, excerpt: text, ordinal: retry?.ordinal ?? ordinal(id),
        notes: [withInspirations(instruction.trim() || (retry ? '换一种写法' : mode === 'edit' ? '默认润色' : '这段话哪里可以写得更好？'), references)],
      }))
      if (originalText) spokenOriginal(project.id, group, originalText)
      setSentBatches(old => {
        const record = old.find(entry => entry.group === group)
        // A restored round already has its original and earlier retries in job history.
        if (!record && retry) return old
        if (!record) return [...old, { project: project.id, group, spoken: originalText, items: sent }]
        return old.map(entry => entry !== record ? entry : { ...entry, items: entry.items.map(row =>
          row.id === retry?.id ? { ...row, retry: undefined, error: undefined, notes: [...row.notes, ...sent[0].notes] } : row) })
      })
      if (retry) patch(retry.id, row => ({ ...row, pending: true, error: undefined }))
      else if (rewrites.length) {
        setRound({ number, id: group, revision: base, source: chapter,
          rows: rewrites.map(item => ({ ...item, ordinal: ordinal(item.id), pending: true })) })
        open()
      }
      const ok = await editGroup(orders, owner.signal, reply => {
        if (owner.signal.aborted) return
        replies.set(reply.id, reply)
        const question = questions.some(q => q.id === reply.id)
        const ref = reply.job && !reply.error && (question ? reply.message : reply.candidate) ? {
          group, pin: reply.id, job: reply.job, startedAt: reply.startedAt, message: reply.message ?? '',
          discussion: question, question: reply.question, ordinal: retry?.ordinal ?? ordinal(reply.id),
        } : undefined
        updateSent(group, reply.id, { error: reply.error, ...(reply.candidate ? { chosen: undefined } : {}) }, ref)
        if (question) {
          if (!reply.error) answered.push(reply.id)
          return
        }
        patch(reply.id, row => {
          if (reply.error && row.reply?.candidate) {
            return { ...row, pending: false, error: reply.error + ' Showing the previous version.' }
          }
          return { ...row, pending: false, reply, error: reply.error, taken: false,
            references: batch.find(item => item.id === reply.id)?.references,
            instruction: retry ? batch[0].instruction || '换一种写法' : row.instruction }
        })
      })
      if (owner.signal.aborted) return
      if (snapshot && replies.size) {
        const rows = snapshot.items.map((old): Annotation => {
          const value = batch.find(item => item.id === old.id)
          const reply = replies.get(old.id)
          if (!value || !reply || reply.error) return old
          const history = old.sent === false ? old.history : [...(old.history ?? []), attempt(old, snapshot)]
          return { ...old, mode: value.mode, history, sent: true, chosen: undefined, reply: reply.text,
            instruction: value.instruction.trim() || (retry ? '换一种写法' : value.mode === 'edit' ? '默认润色' : '这段话哪里可以写得更好？'),
            refs: encodeRefs(value.references?.filter(r => r.scope !== 'batch') ?? value.own, fields[old.id]?.fileIds) }
        })
        const result = { ...snapshot, items: rows }
        const stored = await saveManuscript(project.id, group, result)
        if (owner.signal.aborted) return
        if (!stored) say('Notes have not synced. Compare them before trying again.')
        for (const item of rows) if (item.sent !== false) {
          updateSent(group, item.id, { attempts: [...(item.history ?? []), attempt(item, result)] })
        }
        if (!retry && !rows.some(row => row.sent === false)) {
          unsent.current = undefined
          saveReview(chapter.id, { unsent: undefined })
          setFiles([])
        }
      }
      if (!retry) {
        edits.resolve(answered, batch)
        if (ok) setShared(undefined)
        if (originalText && ok) setFields(old => {
          const next = { ...old }
          for (const row of validRows) if (!batch.some(item => item.id === row.id)) {
            next[row.id] = { ...old[row.id], skip: true }
          }
          return next
        })
      }
      // Returning to writing must not silently include already submitted requests in the next batch.
      if (rewrites.length) setFields(old => {
        const next = { ...old }
        for (const { id, instruction } of rewrites) next[id] = { ...old[id], skip: true, note: instruction }
        return next
      })
      if (answered.length === 1 && !rewrites.length) {
        setDiscussed(orders.find(order => order.id === answered[0])?.span)
      }
      const failed = !ok || answered.length !== questions.length
      if (failed) {
        say('未能完成全部请求。已返回的建议会保留，请核对任务记录。')
        setRound(old => old && ({ ...old, rows: old.rows.map(row => row.pending ?
          { ...row, pending: false, error: 'No suggestion received. Check the task history.' } : row) }))
      }
      if (!failed && !retry) setCommon([])
      done(!!rewrites.length, failed)
    } finally {
      active.current = null
      wait(false)
    }
  }

  const resume = useEffectEvent(() => {
    const incoming = receiveTrialGroup?.()
    if (!incoming) return
    if (incoming.body !== chapter.body || revision.chapters.length !== 1 || revision.initial_placeholder ||
      !incoming.items.every(item => validRows.some(row => row.id === item.id && row.start === item.start &&
        row.end === item.end && row.text === item.text &&
        row.mode === (incoming.originalModes?.find(r => r.id === item.id)?.mode ?? item.mode)))) {
      done(false, true)
      say('保存后的选段与原稿不符，未发送。请重新核对。')
      return
    }
    setCommon(incoming.common ?? [])
    for (const item of validRows) {
      const order = incoming.items.find(row => row.id === item.id)
      const deferred = incoming.deferred?.find(row => row.id === item.id)
      change(item.id, { skip: !order, own: order?.own ?? deferred?.own, note: order?.instruction ?? deferred?.note, context: order?.context })
    }
    void submit(incoming.items, undefined, incoming.spoken)
  })
  useEffect(() => {
    if (ready && !busy && !guest) resume()
  }, [ready, busy, guest])

  // Reopen via read-only job/branch checks. A tick is valid only for that exact suggestion.
  const previous = !guest && valid.length && !round && !draft.dirty ? latestReplies(project, chapter.id, draft.sentBatches) : undefined
  const restorable = validRows.filter(row => row.mode === 'edit' && previous?.has(row.id))
  async function restore() {
    if (blocked || active.current || !previous || !restorable.length) return
    const owner = new AbortController()
    active.current = owner
    wait(true)
    say('')
    open()
    setRound({ number, id: previous.get(restorable[0].id)!.group, revision: revision.id, source: chapter,
      rows: restorable.map(row => {
        const saved = previous.get(row.id)?.ordinal
        return { ...row, pending: true, instruction: 'Previous suggestion',
          ordinal: saved && Number.isSafeInteger(saved) && saved > 0 ? saved : ordinal(row.id) }
      }) })
    try {
      for (const row of restorable) {
        const span = { chapter_id: chapter.id, revision_id: revision.id, start: row.start, end: row.end, text: row.text }
        const { job, group } = previous.get(row.id)!
        const restored = archiveSync && restoreSuggestion(project, chapter, group, row.id, span)
        const reply: EditReply = archiveSync ? restored ||
          { id: row.id, error: 'The suggestion changed. Review it again.' } :
          await reopenReply(project, row.id, span, job, owner.signal)
          .catch(() => ({ id: row.id, error: 'Could not load this suggestion.' }))
        if (owner.signal.aborted) return
        const receipt = read().batches.find(batch => batch.group === previous.get(row.id)!.group)
          ?.items.find(item => item.id === row.id)
        patch(row.id, old => ({ ...old, pending: false, reply, error: reply.error,
          taken: !!reply.candidate && reply.candidate === receipt?.chosen,
          references: restored ? restored.references : splitInspirations(reply.instruction ?? '').references,
          instruction: splitInspirations(reply.instruction ?? '').instruction || 'Original feedback unavailable' }))
      }
    } finally {
      active.current = null
      wait(false)
    }
  }

  function reset(written = false) {
    if (written) setFields(old => Object.fromEntries(Object.entries(old)
      .filter(([id]) => !round?.rows.some(row => row.id === id && row.taken))))
    setRound(undefined)
    say('')
  }

  function changeFiles(patch: (items: string[]) => string[], target?: string) {
    changed.current = true
    if (target) setFields(old => ({ ...old, [target]: { ...old[target], fileIds: patch(old[target]?.fileIds ?? []) } }))
    else setFiles(patch)
  }
  return {
    attachments: archiveSync && !guest ? {
      project: project.id,
      ids: (target?: string) => target ? fields[target]?.fileIds : fileIds,
      async add(files: File[], target?: string) {
        if (blocked) return
        const owner = activeAccess()
        wait(true)
        try {
          const ids = target ? fields[target]?.fileIds : fileIds
          const prepared = await prepare(files, ids?.length ?? 0)
          if (owner !== activeAccess()) return
          const uploaded = await uploadFiles(project.id, prepared)
          if (owner === activeAccess()) changeFiles(old => [...new Set([...old, ...uploaded.map(file => file.id)])], target)
        } catch (error) { say(explain(error)) }
        finally { wait(false) }
      },
      remove: (id: string, target?: string) => { if (!blocked) changeFiles(ids => ids.filter(key => key !== id), target) },
    } : undefined,
    fields, common, setCommon: (items: Inspiration[]) => { changed.current = true; setCommon(items) }, change, preview, discussed, clearDiscussion: () => setDiscussed(undefined), notice, working, blocked, restricted, unavailable,
    writeNotes(notes: Record<string, string>) {
      for (const row of validRows) if (Object.hasOwn(notes, row.id) && notes[row.id] !== row.instruction) {
        change(row.id, { note: notes[row.id] })
      }
    },
    remove(id: string) {
      changed.current = true
      if (validRows.length === 1) setCommon([])
      edits.resolve([id])
      detach(id)
      say('')
    },
    mark(span: Span, mode: Item['mode'] | 'auto') {
      if (!validRows.length && common.length) setCommon([])
      const id = edits.mark(span, mode)
      if (id) changed.current = true
      const existing = validRows.find(row => row.id === id)
      if (id && existing && mode !== 'auto') {
        if (existing.mode !== mode) detach(id)
        change(id, { skip: false, context: existing.mode === mode ? existing.context : undefined })
      }
      return id
    },
    validRows, items, shared, writeShared, sharedError, count: items.length, round, stale, reset, restore: restorable.length ? restore : undefined,
    send: () => ready && !sharedError && submit(items, undefined, spoken ? shared?.text : undefined),
    retryDraft: (id: string) => draft.sentBatches.find(batch => batch.group === round?.id)?.items.find(row => row.id === id)?.retry,
    writeRetry(id: string, retry?: SentItem['retry']) {
      if (round) updateSent(round.id, id, { retry })
    },
    take(id: string) {
      const item = round?.rows.find(row => row.id === id)
      if (!round || !item?.reply?.candidate || blocked || stale) return
      const chosen = item.taken ? undefined : item.reply.candidate
      if (archiveSync) void selectSuggestion(project.id, round.id, id, chosen)
      updateSent(round.id, id, { chosen })
      patch(id, row => ({ ...row, taken: !row.taken }))
    },
    redo(row: Suggestion, instruction: string, references = row.references ?? []) {
      if (!stale) return submit([{ ...row, instruction, references }], row)
    },
  }
}
