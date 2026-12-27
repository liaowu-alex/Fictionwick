import { prepare, uploadFiles } from '../../services/attachments'
import { activeAccess } from '../../stores/access'
import { archiveSync } from '../../stores/archives'
import { resumeBatch, saveBatch } from './archiveBatch'
import { assignReferences, polishInstruction, type Inspiration } from '../../stores/inspirations'
import { useEffect, useRef, useState } from 'react'
import type { Candidate, Chapter, Project, Span } from '../../types/workspace'
import type { QueueControl, QueueGroup } from '../../components/Conversation/PassageQueue'
import { planPassages } from '../../components/Conversation/planPassages'
import { withInspirations } from '../../components/Inspiration/Inspiration'
import { intersect, splicePassages, typingChange } from '../../components/Manuscript/replacements'
import { revealPassage } from '../../components/Manuscript/SelectionActions'
import { useLanguage } from '../../i18n'
import { explain } from '../../utils/requests'
import type { EditOrder } from '../../services/groupEdits'
import { requestProposalEdits } from '../../services/proposalEdits'
import type { useCandidateDraft } from './useCandidateDraft'
import { moveMarks, useProposalNotes, type ProposalMark } from './proposalNotes'

export type ProposalDesk = {
  queueSlot: HTMLDivElement | null; proposalSlot: HTMLDivElement | null
  showChat: () => void; showReading: () => void
}
export type ProposalGroup = ReturnType<typeof useProposalGroup>

function quote(row: Span): Span {
  const { start, end, text, revision_id, chapter_id } = row
  return { start, end, text, revision_id, chapter_id }
}

export function useProposalGroup(project: Project, candidate: Candidate, draft: ReturnType<typeof useCandidateDraft>,
  desk: ProposalDesk, blocked: boolean, read: () => void) {
  const { t } = useLanguage()
  const revision = candidate.revision_id
  const notes = useProposalNotes(project.id, candidate.id, revision, candidate.status === 'ready')
  const { value, update } = notes
  const { rows, shared, queue = true, reviewId } = value
  const [active, highlight] = useState<string>()
  const [notice, say] = useState('')
  const [working, wait] = useState(false)
  const request = useRef<AbortController | null>(null)
  const control = useRef<QueueControl>(null)
  useEffect(() => () => request.current?.abort(), [])
  const chapters = draft.chapters
  function persist(next: typeof value, working = chapters) {
    if (archiveSync && next.batchId) void saveBatch(project.id, candidate.id, revision, working, next)
  }
  function edit(next: typeof value, working = chapters) {
    const batchId = archiveSync && next.rows.length ? next.batchId ?? Date.now() + '.' + crypto.randomUUID() : undefined
    const changed = { ...next, batchId }
    update(changed)
    if (working.every(c => c.body.trim())) persist(changed, working)
  }
  const find = (id: string) => chapters.find(ch => ch.id === id)
  const valid = (row: ProposalMark) => row.revision_id === revision &&
    find(row.chapter_id)?.body.slice(row.start, row.end) === row.text
  const ordered = rows.map((row): ProposalMark => !row.status && !valid(row) ? { ...row, status: 'expired' } : row)
  const reviewing = ordered.some(row => !!row.replies)
  const suggestions = ordered.filter(row => row.replies && !row.status)
  const current = suggestions.find(row => row.id === reviewId) ?? suggestions[0]
  const orders = Object.fromEntries(rows.map((row, index) => [row.id, row.ordinal ?? index + 1]))
  const fields = Object.fromEntries(ordered.map(row => [row.id, { skip: row.skip || !!row.status }]))
  const validRows = ordered.filter(row => !!find(row.chapter_id)).map(row => ({ ...row, own: row.own, automatic: row.automatic, context: row.context, original: row.original ?? quote(row) }))
  const { items: checked, error: sharedError } = planPassages(validRows, fields, shared)
  const common = value.common ?? []
  const items = assignReferences(checked, common)
  const expired = ordered.some(row => row.status === 'expired')
  const unavailable = !notes.loaded || blocked || working
  const message = notice || (expired ? t('部分原句已改动，旧建议已停用。请重新选句。', 'Changed passages cannot use old suggestions. Select them again.') :
    notes.unavailable ? t('本机存储受限，离开前请备份批注。', 'Local storage is limited. Copy your notes before leaving.') : '')

  function open(next: boolean) {
    if (!working && next !== queue) update(old => ({ ...old, queue: next }))
  }
  function revise(id: string, redo?: ProposalMark['redo']) {
    if (unavailable) return
    update(old => ({ ...old, rows: old.rows.map(row => row.id === id ? { ...row, redo } : row) }))
  }
  function reveal(id: string, paper = false) {
    const row = ordered.find(row => row.id === id)
    if (!row || row.status) return
    if (paper) { read(); desk.showReading() }
    requestAnimationFrame(() => {
      const index = chapters.findIndex(c => c.id === row.chapter_id)
      const field = document.querySelectorAll<HTMLTextAreaElement>('.fullReading .candidateChapter textarea.reading')[index]
      if (field && index >= 0) revealPassage(field, chapters[index].body, row)
    })
  }
  function focus(id: string, fromPaper = false) {
    if (working) return
    say('')
    if (fromPaper) desk.showChat()
    if (reviewing) {
      update(old => old.reviewId === id ? old : { ...old, reviewId: id })
      if (!fromPaper) reveal(id, true)
      else requestAnimationFrame(() => desk.proposalSlot?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }))
    } else {
      open(true)
      requestAnimationFrame(() => control.current?.expand(id))
    }
  }
  function mark(span: Span, mode: ProposalMark['mode'] | 'auto') {
    if (unavailable || reviewing) return
    const same = ordered.find(row => !row.status && span.chapter_id === row.chapter_id && intersect(row, span))
    if (same && (same.start !== span.start || same.end !== span.end)) {
      say(t('和已有标记重叠，请调整选区。', 'This overlaps another mark. Adjust the selection.'))
      return
    }
    const id = same?.id ?? crypto.randomUUID()
    const row: ProposalMark = { ...span, id, mode: mode === 'auto' ? 'discuss' : mode, automatic: mode === 'auto',
      own: same?.own, fileIds: same?.fileIds, instruction: same?.instruction ?? '' }
    const next = [...ordered.filter(item => item !== same && !item.status), row]
      .sort((a,b) => chapters.indexOf(find(a.chapter_id)!) - chapters.indexOf(find(b.chapter_id)!) || a.start - b.start)
    edit({ ...value, rows: next.map(row => ({ ...row, ordinal: undefined })), queue: true })
    say('')
    desk.showChat()
    if (same) requestAnimationFrame(() => control.current?.expand(id))
  }
  function change(chapter: Chapter, body: string, cursor: number) {
    if (unavailable || chapter.body === body) return
    if (rows.length) {
      const moved = moveMarks(ordered, chapter.id, body, typingChange(chapter.body, body, cursor))
      const touched = moved.some((row,i) => row.status === 'expired' && !ordered[i].status)
      if (touched) say(t('原句已改，相关标记已失效。其他标记已保留。', 'Changed marks expired. Other marks were kept.'))
      const live = reviewing ? moved : moved.filter(row => !row.status)
      const changed = { ...value, rows: live, common: live.length ? common : undefined, shared: live.length ? shared : undefined }
      edit(changed, chapters.map(c => c.id === chapter.id ? { ...c, body } : c))
    }
    draft.change({ ...chapter, body })
  }
  async function send(retry?: { row: ProposalMark; instruction: string; references?: Inspiration[] }) {
    if (unavailable || request.current || (!retry && (reviewing || sharedError))) return
    const batch = retry ? [{ ...retry.row, instruction: retry.instruction, references: retry.references ?? retry.row.references ?? [] }] : items
    const calls: EditOrder[] = []
    const originals = new Map<string,string>()
    for (const item of batch) {
      const row = ordered.find(row => row.id === item.id)
      if (!row || row.status || !valid(row)) return
      const references = item.references ?? []
      const instruction = item.instruction.trim() || (retry ? '换一种写法，保留原意。' :
        item.mode === 'edit' ? polishInstruction(references) : '这段话哪里可以写得更好？')
      originals.set(row.id, instruction)
      calls.push({ id: row.id, mode: item.mode, span: quote(row), instruction: withInspirations(instruction, references),
        context: item.context, redo_of: retry?.row.replies?.findLast(r => !r.error)?.text })
    }
    if (!calls.length) return
    const owner = new AbortController()
    request.current = owner
    wait(true)
    say('')
    try {
      const replies = await requestProposalEdits(project.id, candidate.id, revision, chapters, calls, owner.signal)
      if (owner.signal.aborted) return
      const next = ordered.map(row => {
        const call = calls.find(c => c.id === row.id)
        if (!call) return row
        const reply = replies.find(r => r.id === call.id)!
        const references = batch.find(item => item.id === row.id)?.references ?? []
        const entry = { references, instruction: originals.get(row.id)!, text: reply.text ?? '', error: reply.error, at: Date.now(),
          tags: references.flatMap(r => r.tags), skills: references.filter(r => r.skill).map(r => r.summary) }
        return { ...row, references, redo: undefined, ordinal: orders[row.id], automatic: false, mode: call.mode!, replies: [...(row.replies ?? []), entry] }
      })
      const id = retry?.row.id ?? calls[0].id
      const batchState = { ...value, rows: next, common: archiveSync ? common : undefined, queue: false, reviewId: id,
        batchId: archiveSync ? value.batchId ?? Date.now() + '.' + crypto.randomUUID() : undefined }
      update(batchState)
      persist(batchState)
      reveal(id, true)
      requestAnimationFrame(() => desk.proposalSlot?.scrollIntoView({ block: 'end' }))
      return true
    } catch (error) {
      if (!owner.signal.aborted) say(explain(error))
    } finally {
      request.current = null
      wait(false)
    }
  }

  function resolve(row: ProposalMark, take: boolean) {
    if (unavailable || !valid(row) || row.status) return
    const chapter = find(row.chapter_id)!
    let next: ProposalMark[]
    let edited = chapters
    if (take) {
      if (row.replies?.at(-1)?.error) return
      const text = row.replies?.at(-1)?.text
      if (row.mode !== 'edit' || text === undefined) return
      const edit = { start: row.start, end: row.end, text }
      const body = splicePassages(chapter.body, [edit])
      if (!body?.trim()) return say(t('不能清空整章，请先补写。', 'A chapter cannot be empty.'))
      next = moveMarks(ordered, row.chapter_id, body, edit, row.id)
      edited = chapters.map(c => c.id === chapter.id ? { ...c, body } : c)
      draft.change({ ...chapter, body })
    } else next = ordered.map(r => r.id === row.id ? { ...r, status: 'kept' } : r)
    say('')
    persist({ ...value, rows: next }, edited)
    const remaining = next.filter(r => !r.status && r.replies)
    const following = remaining.find(r => orders[r.id] > orders[row.id]) ?? remaining[0]
    if (following) {
      update({ ...value, rows: next, reviewId: following.id })
      reveal(following.id, true)
    } else finish(next)
  }

  function finish(next = ordered) {
    const sent = next.filter(row => row.replies).map(row => ({ ...row, references: undefined, own: undefined, redo: undefined }))
    const remaining = next.filter(row => !row.status && !row.replies)
    update({ rows: remaining, queue: false, history: [...value.history, { rows: sent, spoken: shared?.text, fileIds: value.fileIds, common: value.common }] })
    say('')
  }
  function changeFiles(change: (ids: string[]) => string[], target?: string) {
    const old = notes.read()
    edit(target ? { ...old, rows: old.rows.map(row =>
      row.id === target ? { ...row, fileIds: change(row.fileIds ?? []) } : row) }
      : { ...old, fileIds: change(old.fileIds ?? []) })
  }
  const group: QueueGroup = {
    attachments: archiveSync ? {
      project: project.id,
      ids: target => target ? rows.find(row => row.id === target)?.fileIds : value.fileIds,
      async add(files, target) {
        if (unavailable) return
        const owner = activeAccess()
        wait(true)
        say('')
        try {
          const current = target ? rows.find(row => row.id === target) : value
          const prepared = await prepare(files, current?.fileIds?.length ?? 0)
          if (owner !== activeAccess() || !notes.read().rows.length) return
          const uploaded = await uploadFiles(project.id, prepared)
          if (owner !== activeAccess()) return
          changeFiles(old => [...new Set([...old, ...uploaded.map(file => file.id)])], target)
        } catch (error) { say(explain(error)) }
        finally { wait(false) }
      },
      remove(id, target) {
        if (!unavailable) changeFiles(ids => ids.filter(key => key !== id), target)
      },
    } : undefined,
    common, setCommon: items => edit({ ...value, common: items }),
    fields, items, validRows, working, count: items.length, blocked: unavailable || expired,
    notice: message, shared, sharedError, send: async () => { await send() },
    writeNotes(notes) {
      if (unavailable) return
      say('')
      // A single paste may update several numbered instructions in the same render.
      edit({ ...value, rows: ordered.map(row => Object.hasOwn(notes, row.id)
        ? { ...row, instruction: notes[row.id] } : row) })
    },
    writeShared(text) {
      say('')
      edit({ ...value, shared: text ? { text, ids: rows.map(row => row.id) } : undefined })
    },
    change(id, patch) {
      if (unavailable) return
      const span = patch.span
      if (span && ordered.some(r => r.id !== id && span.chapter_id === r.chapter_id && intersect(r, span))) return
      say('')
      edit({ ...value, rows: ordered.map(row => row.id !== id ? row : { ...row, ...span,
        original: span ? row.original ?? quote(row) : row.original, automatic: patch.mode ? false : row.automatic,
        mode: patch.mode ?? row.mode, own: patch.own ?? row.own, instruction: patch.note ?? row.instruction, skip: patch.skip ?? row.skip,
        context: 'context' in patch || patch.mode ? patch.context : row.context }) })
    },
  }
  return { group, validRows, orders, control, reviewing, current, suggestions, queue, open, highlight, focus, reveal,
    active: reviewing ? current?.id : active, value, mark, change, send, revise, resolve, finish, complete: notes.complete,
    unavailable, loaded: notes.loaded, message, working, say,
    reread() {
      update(resumeBatch(project.id, candidate.id, revision))
    },
    remove(id: string) {
      edit({ ...value, rows: ordered.filter(row => row.id !== id), common: rows.length > 1 ? common : undefined, shared: rows.length > 1 ? shared : undefined })
      say('')
    },
    paper: { ...project, revision: { ...project.revision, id: revision, chapters } },
  }
}
