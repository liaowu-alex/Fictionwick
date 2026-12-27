import { archiveSync, flushAnnotations, openArchives, refreshAnnotations, retryArchive, useArchiveProblems } from './archives'
import { useLanguage } from '../i18n'
import { useLiveCommission } from '../hooks/useLiveCommission'
import { commissionedGoal, emptyCommissionBook, matchesCommission } from '../types/liveCommission'
import { usePreferences } from '../pages/Profile/preferences'
import { storyGoal } from './writingDefaults'
import { attachmentOnly, stageFiles, uploadFiles, useFiles } from '../services/attachments'
import { Button, Disclosure, Summary } from '../boardui'
import { createContext, use, useLayoutEffect, useCallback, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import { configure } from '../services/models'
import { requestMethods } from '../services/methods'
import type { MethodRequest, MethodView } from '../types/methods'
import { hasRole, release } from './access'
import { withInspirations, withoutSent, type Inspiration } from './inspirations'
import { readReferences, transferReferences, useInspirationDraft, writeReferences } from './useInspirationDraft'
import { rememberFirstDelivery } from './storyActivity'
import { readDelivery, rememberDelivery, type Delivery } from './delivery'
import type { GuestDesk } from './GuestWorkspace'
import { consumeOpening, pendingOpening, studioPath, takeTrialPassage, type TrialGroup, type TrialPassage } from './entrance'
import { requestEdits, type EditOrder, type EditReply } from '../services/groupEdits'
import { carryOtherPins } from './passagePins'
import { signedAuthor } from '../pages/Access/authorSession'
import type { ModelChange } from '../types/billing'
import { ApiError } from '../services/client'
import { batchOwner, readHistory, readProgress } from '../services/jobs'
import { startRun, type RunKind } from '../services/projects'
import { rememberContinuation } from './continuation'
import { releaseEntry, workspaceEntry } from '../router/workspaceEntry'
import { checkService, readWorkspace, saveWorkspace } from '../services/workspaces'
import type { FeedbackChange } from '../types/feedback'
import type { SourceChange } from '../types/sources'
import type { Change, Chapter, Project, Receipt, Workspace } from '../types/workspace'
import { draftOwner, explain, notes, uncertain } from '../utils/requests'

type Open = (project?: string, shelf?: boolean) => void
type ChapterSaved = (revisionId: string | null) => Promise<void> | void
type StartOptions = { fromHome?: string; sample?: string; planIdea?: string; quote?: string; onReceipt?: (id: string) => void }
function workingTitle(input: string) {
  const line = input.split('\n')[0]
  const first = line.split(/[，。？！；]/)[0]
  return Array.from(first).length >= 4 && Array.from(first).length <= 14
    ? first : Array.from(line).slice(0, 14).join('') + (Array.from(line).length > 14 ? '…' : '')
}
export interface WorkspaceActions {
  commission?: ReturnType<typeof useLiveCommission>
  guest?: GuestDesk
  inspirations: ReturnType<typeof useInspirationDraft>
  files: ReturnType<typeof useFiles>
  delivery?: Delivery
  dismissDelivery?: (remove?: boolean) => void
  data: Workspace
  open: Open
  busy: boolean
  refresh: (settledJob?: string) => Promise<void>
  methods: (request: MethodRequest) => Promise<MethodView | undefined>
  save: (change: Change, onChapterSaved?: ChapterSaved, onDecisionError?: (error: unknown) => void) => Promise<boolean>
  saveSource: (change: SourceChange) => Promise<{ project: Project; receipt: Receipt } | undefined>
  saveFeedback: (change: FeedbackChange) => Promise<{ project: Project; receipt: Receipt } | undefined>
  run: (kind: RunKind, options?: Pick<StartOptions, 'sample' | 'planIdea' | 'quote' | 'onReceipt'>) => Promise<boolean>
  openingText: string
  receiveTrialPassage: () => TrialPassage | undefined
  receiveTrialGroup?: () => TrialGroup | undefined
  editGroup?: (orders: EditOrder[], signal: AbortSignal, onReply: (reply: EditReply) => void) => Promise<boolean>
  looseSheet: { current: string }
  draft: string
  edit: (text: string) => void
  receipt: string
  openBatch: () => Promise<void>
}

export const WorkspaceContext = createContext<WorkspaceActions | null>(null)
export function useWorkspace() {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('无法访问当前工作区。')
  return value
}

export function WorkspaceProvider({ projectId, open, children }: {
  projectId?: string; open: Open; children: ReactNode
}) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const navigation = useNavigationType()
  const [entry] = useState(() => workspaceEntry(location.key, projectId))
  const initial = use(entry)
  const account = initial.data && openArchives()
  const accountError = account && use(account)
  const manuscript = initial.data && projectId && openArchives(projectId)
  const manuscriptError = manuscript && use(manuscript)
  const storageError = accountError || manuscriptError
  const problem = useArchiveProblems().find(entry => entry.pending.archive_kind !== 'profile' &&
    (!entry.pending.project_id || entry.pending.project_id === projectId))
  useLayoutEffect(() => { releaseEntry(entry) }, [entry])
  const [opening, setOpening] = useState(() => location.pathname === studioPath &&
    (projectId || !location.search) && navigation !== 'POP' ? pendingOpening(projectId) : undefined)
  const [arrival] = useState(location.key)
  const incoming = useRef<ReturnType<typeof takeTrialPassage>>(undefined)
  const followUp = useRef<typeof opening>(undefined)
  useLayoutEffect(() => {
    const target = projectId && navigation === 'REPLACE' && location.pathname === studioPath &&
      location.search === '?project_id=' + encodeURIComponent(projectId) ? projectId : undefined
    const trial = takeTrialPassage(target)
    if (trial) incoming.current = trial
    // Claim only on the committed destination, before child passive effects
    // restore the selection. A later visit from the shelf is not a handoff.
    if (opening?.projectId && consumeOpening(opening) && opening.projectId === target) followUp.current = opening
  }, [navigation, location.pathname, location.search, projectId, opening])
  function receiveTrial<T extends 'selection' | 'group'>(key: T) {
    const trial = incoming.current
    if (trial && location.key === arrival && trial.projectId === projectId && trial.author === signedAuthor()) {
      const value = trial[key]
      delete trial[key]
      return value
    }
  }
  const [data, setData] = useState<Workspace | undefined>(initial.data)
  const commission = useLiveCommission()
  const [error, setError] = useState(() => initial.data ? '' : explain(initial.error))
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState(() => notes(projectId).get('draft'))
  const files = useFiles(projectId)
  const { prefs } = usePreferences()
  const [delivery, setDelivery] = useState(() => readDelivery(projectId))
  const inspirations = useInspirationDraft(projectId, undefined, !opening)
  const clearReferences = inspirations.clear
  function dismissDelivery(remove = false) {
    if (remove && delivery) {
      if (delivery.references) clearReferences(delivery.references)
      if (delivery.fileIds?.length) files.setFiles(files.items.filter(item => !delivery.fileIds?.includes(item.id)))
      const local = notes(projectId)
      const key = projectId ? 'run' : 'save'
      const pending = JSON.parse(local.get(key) || 'null')
      if (pending && (projectId ? delivery.requestId === pending.request_id
        : pending.change?.kind === 'create' && pending.change.idea === delivery.text.trim())) local.set(key, '')
    }
    rememberDelivery(projectId)
    setDelivery(undefined)
  }
  const [receipt, setReceipt] = useState('')
  const [pendingRun, setPendingRun] = useState('')
  const locked = useRef(false)
  // Associate only the sheet being edited in this tab. The draft body stays
  // in its existing local draft store and is never part of a chat request.
  const looseSheet = useRef('')
  const firstBook = useRef<{ id: string; version: number } | null>(null)
  const writing = useRef<{ id: string; version: number; request_id: string; chapter: Chapter } | null>(null)
  const adoption = useRef<{ version: number; request_id: string; change: Change } | null>(null)
  const active = useRef(true)

  const syncWorkspace = useCallback(async (settledJob?: string, accepted?: { project: Project; id: string }) => {
    const next = await readWorkspace(projectId)
    if (active.current && accepted && next.project) {
      try { await carryOtherPins(accepted.project, next.project, accepted.id) }
      catch { setError('Revision accepted. Check the remaining selections in this chapter. Their positions could not be updated.') }
    }
    setData(last => last && (last.version > next.version || last.config_version > next.config_version) ? last : next)
    if (settledJob) setPendingRun(id => id === settledJob ? '' : id)
    return next
  }, [projectId])

  const refresh = useCallback(async (settledJob?: string, accepted?: { project: Project; id: string }) => {
    try {
      await syncWorkspace(settledJob, accepted)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NOT_FOUND' && active.current) open(undefined, true)
      else setError(explain(err))
    }
  }, [syncWorkspace, open])

  const { clearDelivered } = files
  const recover = useCallback(async () => {
    const local = notes(projectId)
    setError(local.get('notice'))
    local.set('notice', '')
    try {
      // A tab may have closed after dispatch but before the acknowledgement reached it.
      const focus = local.get('focus_job')
      if (focus) {
        setReceipt(focus)
        local.set('focus_job', '')
      }
      const pending = local.get('run')
      if (projectId && pending) {
        const { request_id, input, kind, attachmentIds, references, original } = JSON.parse(pending)
        const [found] = (await readHistory(projectId, 1, request_id)).items
        if (release && kind?.live && pending === local.get('run')) {
          if (!found || found.mode !== 'live' || found.scope !== 'full') {
            setError('No receipt yet. Check the original task again later. Nothing was resubmitted.')
            return
          }
          local.set('recovered', found.id)
          setError('')
        }
        if (found && pending === local.get('run')) {
          if (kind?.full) local.set('methods.' + found.id, String(kind.methods))
          if (kind?.delegate) local.set('delegation.' + found.id, JSON.stringify(kind.delegate))
          if (kind?.continuation_id) {
            const warning = await rememberContinuation(projectId, found.id, kind)
            if (warning) setError(warning)
          }
          if (readDelivery(projectId)?.requestId === request_id) {
            rememberDelivery(projectId)
            setDelivery(row => row?.requestId === request_id ? undefined : row)
          }
          if (attachmentIds?.length) clearDelivered(attachmentIds)
          if (references?.length) clearReferences(references)
          setReceipt(found.id)
          setPendingRun(found.id)
          local.set('run', '')
          if (input && local.get('draft').trim() === (original ?? input)) {
            local.set('draft', '')
            setDraft('')
          }
        }
      }
    } catch (err) {
      setError(explain(err))
    }
  }, [projectId, clearDelivered, clearReferences])

  async function load() {
    try {
      await checkService()
      await syncWorkspace()
      await recover()
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NOT_FOUND') open(undefined, true)
      else setError(explain(err))
    }
  }

  const onEntry = useEffectEvent(() => {
    if (initial.error instanceof ApiError && initial.error.code === 'NOT_FOUND') open(undefined, true)
    if (initial.data) void recover()
  })
  useEffect(() => {
    active.current = true
    onEntry()
    return () => { active.current = false }
  }, [])

  async function openBatch() {
    const id = data?.active_job_id
    if (!id) return
    try {
      const owner = await batchOwner(id)
      setError('')
      if (owner === projectId) setReceipt(id)
      else {
        notes(owner).set('focus_job', id)
        open(owner)
      }
    } catch (err) {
      setError(explain(err))
      await refresh()
    }
  }

  function edit(text: string) {
    setDraft(text)
    notes(projectId).set('draft', text)
    if (!projectId && notes().get('merged')) notes().set('merged', '')
  }

  async function mutate(action: () => Promise<void>, onFailure?: (err: unknown) => void, refreshConflict = true) {
    if (locked.current || !data) return false
    locked.current = true
    setBusy(true)
    setError('')
    try {
      await action()
      return true
    } catch (err) {
      if (onFailure) onFailure(err)
      else setError(explain(err))
      if (refreshConflict && err instanceof ApiError && err.code === 'CONFLICT') await refresh()
      return false
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  // Other projects can advance the workspace counter while an author decides.
  // Compare the whole visible story (including approvals), its tasks and model
  // choices before the FIRST dispatch. Never repeat a POST on conflict.
  async function runVersion(strict = false) {
    const previous = data!
    const latest = await readWorkspace(projectId)
    const basis = (w: Workspace) => JSON.stringify([
      w.project, w.models, w.config_version, w.reader_options,
      projectId && w.active_job_id, w.books.find(book => book.id === projectId),
    ])
    if (!active.current || (strict && latest.version !== previous.version) || basis(latest) !== basis(previous)) {
      throw new ApiError(t('本作或模型已变化，请重新核对。', 'The story or model changed. Review it before sending.'), 'CONFLICT')
    }
    return latest.version
  }

  // Reuse the exact original payload on an explicit retry, including the project ID of a new book.
  async function commit(input: Change, strict = false) {
    const change = input.kind === 'create' && !input.idea && !input.chapters && !input.goal && prefs.writingLength
      ? { ...input, goal: prefs.writingLength } : input
    const store = notes(projectId)
    const prior = JSON.parse(store.get('save') || 'null')
    // A changed preference cannot turn an uncertain first save into a second story.
    if (change.kind === 'create' && prior?.change?.kind === 'create' &&
        prior.change.goal !== change.goal && JSON.stringify({ ...prior.change, goal: change.goal }) === JSON.stringify(change)) {
      throw new Error(t('上次创建作品还未确认，请先在我的作品里核对，或恢复原目标字数后重试。',
        'Creation was not confirmed. Check My stories or restore the previous target length before retrying.'))
    }
    const command = prior && JSON.stringify(prior.change) === JSON.stringify(change)
      ? prior
      : { id: change.kind === 'create' ? crypto.randomUUID() : projectId,
          version: change.kind === 'create' && !projectId ? await runVersion(strict) : data!.version,
          request_id: crypto.randomUUID(), change }
    store.set('save', JSON.stringify(command))
    try {
      const result = await saveWorkspace(command.id, command.version, change, command.request_id)
      store.set('save', '')
      return { id: command.id as string, version: result.version, revisionId: result.revision_id }
    } catch (err) {
      if (!uncertain(err)) store.set('save', '')
      throw err
    }
  }

  // Manuscript text belongs in IndexedDB. Keep only the pending PUT in this tab
  // so that a full localStorage quota cannot prevent sending the save request.
  async function saveChapter(chapter: Chapter, onSaved?: ChapterSaved) {
    let id = projectId
    let version = data!.version
    if (!id) {
      const created = firstBook.current ??= await commit({ kind: 'create', title: 'Untitled story', idea: '' })
      id = created.id
      const book = (await readWorkspace(id)).project!
      if (!book.revision.initial_placeholder) {
        throw new Error('新稿已变化，请从最近项目打开后对照未保存文字。')
      }
      chapter = { ...chapter, id: book.revision.chapters[0].id }
      version = created.version
    }
    const prior = writing.current
    const command = prior && JSON.stringify(prior.chapter) === JSON.stringify(chapter)
      ? prior : { id, version, chapter, request_id: crypto.randomUUID() }
    writing.current = command
    try {
      const ack = await saveWorkspace(id, command.version, { kind: 'save_chapter', chapter }, command.request_id)
      writing.current = null
      // Publish the revision and retire the acknowledged draft in the same render.
      // The following read of recomputed evidence may be slow or interrupted.
      const revisionId = ack.revision_id
      await flushSync(() => {
        if (projectId && ack.changed && revisionId) setData(current => {
          if (!current?.project || current.version !== command.version || ack.version <= current.version) return current
          const { project } = current
          const revision = project.revision
          return { ...current, version: ack.version, project: {
            ...project, history: [...project.history, revisionId],
            revision: { ...revision, id: revisionId, parent_id: revision.id, initial_placeholder: false,
              chapters: revision.chapters.map(c => c.id === chapter.id ? chapter : c),
              memories: revision.memories.map(m => ({ ...m, status: 'pending' })) },
          } }
        })
        return onSaved?.(revisionId)
      })
    } catch (err) {
      if (!uncertain(err)) writing.current = null
      throw err
    }
    if (!projectId) {
      transferReferences(id, inspirations.manual)
      if (draft) {
        notes(id).set('draft', draft)
        if (notes().get('draft') === draft) edit('')
      }
      if (active.current) open(id)
    } else await refresh()
  }

  function save(change: Change, onChapterSaved?: ChapterSaved, onDecisionError?: (error: unknown) => void) {
    return mutate(async () => {
      const review = archiveSync && (change.kind === 'accept' || change.kind === 'reject') && change.annotation_versions
      if (archiveSync && projectId && change.kind === 'accept_group' && !await flushAnnotations(projectId)) {
        throw new Error('批注尚未同步，请先核对后再写入正文。')
      }
      if (change.kind === 'save_chapter') return saveChapter(change.chapter, onChapterSaved)
      if (change.kind === 'accept' && change.edits && projectId) {
        // The edited text already has its own draft store. Keep retries in
        // memory, without duplicating private manuscript text in localStorage.
        const previous = adoption.current
        const command = previous && JSON.stringify(previous.change) === JSON.stringify(change)
          ? previous : { version: data!.version, request_id: crypto.randomUUID(), change }
        adoption.current = command
        try {
          const ack = await saveWorkspace(projectId, command.version, change, command.request_id)
          if (review) await refreshAnnotations(projectId)
          const { project } = await syncWorkspace()
          if (!project || project.revision.id !== ack.revision_id ||
              !project.candidates.some(c => c.id === change.candidate_id && c.status === 'accepted') ||
              !change.edits.every(edit => project.revision.chapters.some(chapter =>
                chapter.id === edit.chapter_id && chapter.body === edit.body && chapter.title === edit.title))) {
            throw new Error('采纳后的版本有变化，请核对正文与版本记录。')
          }
          adoption.current = null
        } catch (err) {
          if (!uncertain(err)) adoption.current = null
          throw err
        }
        return
      }
      const { id, revisionId } = await commit(change)
      if (review && projectId) await refreshAnnotations(projectId)
      if (change.kind === 'create') {
        if (!projectId && !change.idea) transferReferences(id, inspirations.manual)
        if (!projectId && !change.idea && looseSheet.current) notes(id).set('firstSheet', looseSheet.current)
        if (change.idea) notes(id).set('draft', change.idea)
        else if (draft && !change.chapters) {
          notes(id).set('draft', draft)
          if (notes().get('draft') === draft) edit('')
        }
        if (active.current) open(id)
      } else if (change.kind === 'accept' && data?.project) {
        await refresh(undefined, { project: data.project, id: change.candidate_id })
      } else if (change.kind === 'accept_group') {
        const { project } = await syncWorkspace()
        if (!project || project.revision.id !== revisionId || project.revision.parent_id !== data?.project?.revision.id ||
          change.candidate_ids.some(key => !project.candidates.some(c => c.id === key && c.status === 'accepted'))) {
          throw new Error('写入后版本有变化，请重新核对正文和版本记录。')
        }
      } else await refresh()
    }, onDecisionError, !onDecisionError)
  }

  // Keep pending source material and platform records in memory. Never mirror them
  // to localStorage, even while retrying a response lost after the server committed.
  const sourceRequest = useRef<{ version: number; request_id: string; change: SourceChange | FeedbackChange } | null>(null)
  async function saveRecord(change: SourceChange | FeedbackChange) {
    let result: { project: Project; receipt: Receipt } | undefined
    if (!projectId || !data) return
    await mutate(async () => {
      const prior = sourceRequest.current
      const request = prior && JSON.stringify(prior.change) === JSON.stringify(change)
        ? prior : { version: data.version, request_id: crypto.randomUUID(), change }
      sourceRequest.current = request
      try {
        const receipt = await saveWorkspace(projectId, request.version, change, request.request_id)
        const next = await syncWorkspace()
        if (!next.project || next.version < receipt.version) throw new Error('请重新读取本作资料。')
        sourceRequest.current = null
        result = { project: next.project, receipt }
      } catch (err) {
        if (!uncertain(err)) sourceRequest.current = null
        throw err
      }
    })
    return result
  }

  // Search returns names without a version. Only use a result bracketed by
  // the same workspace version, even when a peer found an identical name.
  async function methods(request: MethodRequest) {
    if (!projectId || !data?.project || !hasRole('author')) return
    let view: MethodView | undefined
    await mutate(async () => {
      try {
        const reply = await requestMethods(projectId, request)
        if (!active.current) return
        const current = await syncWorkspace()
        const names = current.project?.names ?? []
        if (request.action === 'search') {
          if (current.version === data.version) {
            view = { version: data.version, names: reply.names }
            return
          }
          // Changing the displayed mapping can itself advance the version once.
          // Discard that reply and check the same query once at the new version.
          // Never repeat a selection or veto.
          if (active.current && current.version === data.version + 1) {
            const checked = await requestMethods(projectId, request)
            if (!active.current) return
            const latest = await syncWorkspace()
            if (latest.version === current.version && checked.names.length === reply.names.length &&
                checked.names.every((name, index) => name === reply.names[index])) {
              view = { version: current.version, names: checked.names }
              return
            }
          }
          view = { version: current.version, names: [], error: 'This story has changed. Search again before choosing.' }
        } else if (names.includes(request.name) === (request.action === 'select')) {
          view = { version: current.version, names,
            notice: request.action === 'select' ? 'Selected for this story.' : 'Rejected for this story. This technique will no longer be used.' }
        } else {
          view = { version: current.version, names: [], error: 'This story has changed. Choose again.' }
        }
      } catch (err) {
        if (!active.current) return
        const conflict = err instanceof ApiError && err.code === 'CONFLICT'
        view = { version: data.version, names: [], error: conflict
          ? 'This story has changed. Search again before choosing.'
          : request.action === 'search' ? 'Technique search is unavailable. You can keep writing.'
          : 'Reload the story to check the result. You can keep writing.' }
        if (request.action !== 'search') await refresh()
      }
    })
    return view
  }

  function editGroup(orders: EditOrder[], signal: AbortSignal, onReply: (reply: EditReply) => void) {
    if (!projectId || !orders.length) return Promise.resolve(false)
    return mutate(async () => {
      let latest: string | undefined
      try {
        await requestEdits(projectId, orders, signal, reply => {
          if (signal.aborted) return
          if (reply.job) latest = reply.job
          onReply(reply)
        })
      } finally {
        if (active.current && !signal.aborted) {
          await syncWorkspace()
          if (latest) setReceipt(latest)
        }
      }
    })
  }

  function run(kind: RunKind, { fromHome, sample, planIdea, quote, onReceipt }: StartOptions = {}) {
    const full = typeof kind === 'object' && 'full' in kind
    const commissioned = !!(commission && full && kind.live)
    const writingChapter = typeof kind === 'object' && !full
    const submitted = fromHome ?? sample ?? planIdea ?? quote ?? draft
    const attached = typeof kind === 'string' && sample === undefined && quote === undefined &&
      (fromHome === undefined || opening?.projectId === projectId && !!projectId) ? files.items : []
    // A sample or the separate homepage form must never send another draft’s references.
    const references: Inspiration[] = (typeof kind === 'string' || full) && sample === undefined && quote === undefined
      ? fromHome === undefined ? inspirations.references : opening?.references ?? [] : []
    if (full && references.some(item => !item.skill || kind.live)) {
      setError('Use ideas in local discussions and skills in local demos only. Check your attachments and mode.')
      return Promise.resolve(false)
    }
    const input = writingChapter ? '' : withInspirations(submitted.trim(), references) ||
      (attached.length && kind === 'chat' ? attachmentOnly : '')
    if (writingChapter ? !projectId : !input) return Promise.resolve(false)
    const sending: Delivery | undefined = typeof kind === 'string' && quote === undefined
      ? { kind, text: submitted, references, fileIds: attached.map(item => item.id), at: new Date().toISOString(), sample: !!sample, state: 'sending' } : undefined
    const owner = draftOwner()
    let destination = projectId
    let requestId: string | undefined
    let received = false
    let inFlight = false
    function failed(err: unknown) {
      if (owner !== draftOwner()) return
      if (!sending || received) return setError(explain(err))
      const failure: Delivery = {
        ...sending, requestId, state: inFlight ? 'unknown' : 'failed',
        reason: inFlight && uncertain(err) ? undefined : explain(err),
      }
      rememberDelivery(destination, failure)
      // After a create, the retry belongs only to the new project's draft.
      // The outgoing page stays mounted while the destination is loading.
      if (destination === projectId) setDelivery(failure)
    }
    return mutate(async () => {
      if (sending) setDelivery(sending)
      if (commissioned) {
        const info = await commission.reload()
        if (!active.current || owner !== draftOwner()) return
        if (info?.state !== 'available' || info.config_version !== kind.live!.config_version ||
            info.cap_cny !== kind.live!.cap_cny || JSON.stringify(commission.info) !== JSON.stringify(info)) {
          throw new ApiError('真实委托授权已变更，请重新核对。', 'CONFLICT')
        }
        if (!matchesCommission(input) || kind.methods || kind.redo_of || files.items.length ||
            (data!.project && (!emptyCommissionBook(data!.project, input) || (await readHistory(data!.project.id)).items.length))) {
          throw new Error('真实委托仅限无历史的新作，请核对原话和发送范围。')
        }
        if (projectId && notes(projectId).get('run')) {
          await recover()
          if (!notes(projectId).get('run')) return
          throw new Error('上次发送尚待核对，请先查询原任务。')
        }
      }
      const book = projectId ? { id: projectId, version: data!.version }
        : await commit({
            kind: 'create', title: sample ? 'A Letter Ten Years Late' : submitted.trim() ? workingTitle(submitted.trim()) : 'Untitled story',
            idea: submitted.trim(), goal: commissioned ? commissionedGoal : sample ? undefined : storyGoal(submitted, prefs.writingLength),
          }, commissioned)
      if (owner !== draftOwner() || fromHome && opening?.owner?.aborted) return
      const store = notes(book.id)
      destination = book.id
      if (!projectId) {
        rememberFirstDelivery(book.id, null)
        if (sending) rememberDelivery()
        if (!sample && !fromHome && looseSheet.current) store.set('firstSheet', looseSheet.current)
        store.set('draft', submitted)
        transferReferences(book.id, references)
        if (!sample && notes().get('draft') === submitted) edit('')
      }
      let attachmentIds: string[] | undefined
      if (attached.length) {
        if (!projectId) {
          stageFiles(book.id, attached)
          files.setFiles([])
        }
        const saved = await uploadFiles(book.id, attached)
        if (owner !== draftOwner()) return
        if (projectId) files.setFiles(saved)
        else stageFiles(book.id, saved)
        attachmentIds = saved.map(item => item.id)
        if (sending) sending.fileIds = attachmentIds
      }
      const previous = JSON.parse(store.get('run') || 'null')
      const retry = sending && delivery?.state === 'unknown' && delivery.requestId &&
        delivery.kind === kind && delivery.text.trim() === submitted.trim() &&
        JSON.stringify(delivery.references ?? []) === JSON.stringify(references) &&
        JSON.stringify(delivery.fileIds ?? []) === JSON.stringify(attachmentIds ?? []) ? delivery : undefined
      const replay = previous?.input === input && JSON.stringify(previous.attachmentIds) === JSON.stringify(attachmentIds) &&
        JSON.stringify(previous.kind) === JSON.stringify(kind) &&
        (!retry || previous.request_id === retry.requestId)
      const privateRun = typeof kind === 'object' && 'action' in kind
      // A fast follow-up can beat the next poll. Only synchronize our own
      // outstanding receipt; never rebase an ordinary write or retry a 409.
      if (!replay && projectId && pendingRun) {
        const { job } = await readProgress(projectId, pendingRun, 0, new AbortController().signal)
        if (job.status === 'running') throw new Error('本作已有运行中的任务，请先查看进度。')
        const next = await syncWorkspace(pendingRun)
        if (!active.current) return
        if ((privateRun || typeof kind === 'object' && 'config_version' in kind && kind.config_version !== undefined) &&
            (data!.version !== next.version ||
            data!.config_version !== next.config_version)) {
          throw new Error('创作依据已变化，请重新核对本次授权。')
        }
        if (next.project?.revision.id !== data!.project?.revision.id) {
          throw new Error('底稿已变化，请核对后再发送。')
        }
        book.version = next.version
      }
      if (!replay && !retry && !pendingRun && projectId && (full || typeof kind === 'string')) {
        book.version = await runVersion(commissioned)
        if (owner !== draftOwner() || !active.current) return
      }
      if (privateRun && !kind.continuation_id && !replay) {
        // Ordinary discussion has no API-015 ticket to validate its displayed route.
        const current = await readWorkspace(book.id)
        if (!active.current) return
        if (current.version !== book.version || current.config_version !== kind.config_version) {
          throw new ApiError('本作或模型已变化，请重新核对。', 'CONFLICT')
        }
      }
      const request = replay ? previous : { kind, input, attachmentIds,
        ...(references.length && { references, original: submitted.trim() }), version: book.version, request_id: crypto.randomUUID() }
      requestId = retry?.requestId ?? request.request_id
      // If another tab changed the local slot, look up the old ID but don't
      // regenerate a POST with different parameters or discard the other run.
      const lookupOnly = !!retry && !replay
      const payload = JSON.stringify(request)
      if (!lookupOnly) store.set('run', payload)
      if (sending) rememberDelivery(book.id, { ...sending, requestId, state: 'unknown' })
      try {
        let id: string
        // An unsuccessful lookup cannot rule out delivery. Never treat a
        // lookup error as a rejection of the original POST.
        inFlight = true
        const known = (replay || lookupOnly) && sending ? (await readHistory(book.id, 1, requestId)).items[0] : undefined
        if (owner !== draftOwner()) return
        if (known) id = known.id
        else {
          if (lookupOnly) throw new Error('原请求已变化，请核对任务记录。')
          try {
            id = (await startRun(book.id, kind, input, request.version, request.request_id, attachmentIds)).job_id
          } catch (err) {
            if (!uncertain(err)) {
              inFlight = false
              if (store.get('run') === payload) store.set('run', '')
              throw err
            }
            if (owner !== draftOwner()) return
            const [found] = (await readHistory(book.id, 1, request.request_id)).items
            if (!found) throw err
            if (commissioned) {
              if (found.mode !== 'live' || found.scope !== 'full') throw err
              store.set('recovered', found.id)
            }
            id = found.id
          }
        }
        if (owner !== draftOwner()) return
        received = true
        if (references.length) {
          if (projectId) clearReferences(references)
          else writeReferences(book.id, withoutSent(readReferences(book.id), references))
        }
        if (attachmentIds?.length) {
          if (projectId) files.setFiles([])
          else stageFiles(book.id, [])
        }
        if (sending) {
          if (readDelivery(book.id)?.requestId === requestId) rememberDelivery(book.id)
          setDelivery(undefined)
        }
        if (typeof kind === 'object' && 'delegate' in kind && kind.delegate) {
          store.set('delegation.' + id, JSON.stringify(kind.delegate))
        }
        if (typeof kind === 'object' && 'issue_id' in kind && kind.issue_id) {
          store.set('issue.' + id, kind.issue_id)
        }
        if (full) store.set('methods.' + id, String(kind.methods))
        if (commissioned) {
          if (!projectId) store.set('focus_job', id)
          else void commission.reload()
        }
        if (privateRun && kind.continuation_id) {
          const warning = await rememberContinuation(book.id, id, kind)
          if (warning) setError(warning)
        }
        setReceipt(id)
        onReceipt?.(id)
        setPendingRun(id)
        if (!lookupOnly && store.get('run') === payload) store.set('run', '')
        // While an edit is in flight the author may still save the original.
        if (typeof kind === 'object' && ('span' in kind || 'candidate_action' in kind || 'reader_ids' in kind || 'observation_id' in kind || 'fill_selection' in kind || full)) await refresh()
        if (!writingChapter && !quote) {
          if (store.get('draft') === submitted) store.set('draft', '')
          setDraft(text => text === submitted ? '' : text)
        }
        // A 202 may expose only the author's message and a transient version.
        // The progress reader loads the reply and its workspace version together when settled.
      } catch (err) {
        if (commissioned) {
          void commission.reload()
          if (inFlight && !received) err = new Error('未确认真实委托是否送达，请重查原任务。没有重新提交。')
        }
        if (!projectId && !sending) store.set('notice', explain(err))
        throw err
      }
    }, sending ? failed : undefined).then(ok => {
      // Persist any error before changing the provider's project key.
      if (!projectId && destination && active.current) {
        if (fromHome) navigate(studioPath + '?project_id=' + encodeURIComponent(destination), { replace: true })
        else open(destination)
      }
      return ok
    })
  }

  const startDiscussion = useEffectEvent(async () => {
    if (!opening || locked.current) return
    const allowed = opening.projectId
      ? followUp.current === opening && location.key === arrival && opening.author === signedAuthor()
      : consumeOpening(opening)
    followUp.current = undefined
    if (!allowed) {
      setOpening(undefined)
      return
    }
    // Consume before the first await. Retries, remounts and history traversal
    // cannot turn a stored draft into a second run.
    const sent = await run('chat', { fromHome: opening.text })
    if (!active.current || opening.owner?.aborted) return
    if (!sent && draft.trim() && draft !== opening.text) {
      // Creation failed with an existing draft. Recover both for manual review.
      edit(draft + '\n\n' + opening.text)
      notes().set('merged', 'yes')
    }
    setOpening(undefined)
  })
  useEffect(() => {
    if (data && opening) void startDiscussion()
  }, [data, opening])

  return <WorkspaceContext.Provider value={data ? { data, commission, open, busy: busy || !!opening, refresh, save, methods,
    saveSource: saveRecord, saveFeedback: saveRecord, run, looseSheet, openingText: opening?.text ?? '',
    files, inspirations, draft: opening ? '' : draft, edit, receipt, openBatch, editGroup, delivery, dismissDelivery,
    receiveTrialPassage: () => receiveTrial('selection'), receiveTrialGroup: () => receiveTrial('group') } : null}>
    {error && <div role="alert" className="notice">{error} {data?.active_job_id && <Button onClick={openBatch}>{t('返回原任务', 'Back to task')}</Button>}
      <Button onClick={load}>{commission && notes(projectId).get('run') ? t('重查原任务', 'Check original task') : t('重新读取', 'Reload')}</Button>
      {!data && <Button onClick={() => navigate('/')}>{t('返回首页', 'Back home')}</Button>}
      <Button onClick={() => open(undefined, true)}>{hasRole('admin') ? 'Admin home' : t('全部项目', 'All projects')}</Button></div>}
    {problem && <div role="alert" className="notice">{problem.warning}
      {problem.remote && <Disclosure><Summary>{t('查看新版', 'View newer version')}</Summary><pre>{JSON.stringify(problem.remote.value, null, 2)}</pre></Disclosure>}
      <Button onClick={() => void retryArchive(problem)}>{problem.remote ? t('按新版重新提交', 'Resubmit') : t('重试', 'Retry')}</Button>
    </div>}
    {storageError ? <div role="alert" className="notice">{storageError}<Button onClick={() => window.location.reload()}>{t('重新读取', 'Reload')}</Button></div> :
    data ? children : !error && <p role="status" className="loading">{t('正在打开本机工作区…', 'Opening workspace…')}</p>}
  </WorkspaceContext.Provider>
}

// Configuration and manuscript versions are independent. Never replay a change
// against a newer configuration without the operator reviewing it first.
export function useConfiguration() {
  const { data: { config_version }, refresh } = useWorkspace()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const locked = useRef(false)
  const retry = useRef<{ key: string; request_id: string } | null>(null)

  async function update(change: ModelChange) {
    if (locked.current || conflict) return
    locked.current = true
    setSaving(true)
    setError('')
    const key = change.kind === 'credential' ? null : JSON.stringify([config_version, change])
    const request_id = retry.current?.key === key ? retry.current.request_id : crypto.randomUUID()
    retry.current = null
    try {
      const receipt = await configure(config_version, change, request_id)
      await refresh()
      return receipt
    } catch (err) {
      if (key && uncertain(err)) retry.current = { key, request_id }
      if (err instanceof ApiError && err.code === 'CONFLICT') setConflict(true)
      setError(explain(err))
    } finally {
      locked.current = false
      setSaving(false)
    }
  }
  return { update, saving, error, conflict }
}
