import { DirectorReply } from '../../components/Conversation/DirectorReply'
import { Attachments } from '../../components/Conversation/Attachments'
import { attachmentOnly, readFiles } from '../../services/attachments'
import { MessageTime } from '../../components/Conversation/MessageTime'
import { Chevron } from '../../boardui/Chevron'
import { useLocation, useNavigate } from 'react-router'
import { ProjectTools } from '../../components/Shell/ProjectTools'
import { Button, Input, Disclosure, Summary } from '../../boardui'
import { deskCandidates } from '../../utils/candidates'
import { CommissionLink } from '../../components/Grant/CommissionConsent'
import { commissionedCandidate, revisionVersions } from '../../types/liveCommission'
import { useAccess } from '../../stores/AccessProvider'
import { ProposalArchive } from '../Compare/ProposalArchive'
import { archiveSync } from '../../stores/archives'
import { SentNotes, useSentTurns, type ReviewLink } from '../../components/Conversation/SentNotes'
import { receipts, threads, type SentBatch } from '../../stores/groupReceipts'
import { notes } from '../../utils/requests'
import { lazy, Fragment, useMemo, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import {
  RiAddLine, RiArrowDownLine, RiDraftLine, RiEdit2Line, RiGlassesLine, RiHistoryLine,
  RiLightbulbLine, RiFolderOpenLine, RiQuillPenLine, RiCloseLine, RiDownloadLine, RiTimeLine,
  RiArrowRightUpLine, RiCheckLine, RiFileCopyLine, RiChat3Line, RiBookOpenLine, RiFullscreenLine, RiFullscreenExitLine,
  RiLayoutRightLine, RiFileTextLine, RiSideBarLine, RiBook2Line,
} from '@remixicon/react'
import { BrandMark, Header, ProjectMenu } from '../../components/Shell/Shell'
import { WelcomeSwallow } from './WelcomeSwallow'
import { ColumnDividers } from '../../components/Shell/ColumnDividers'
import { useLanguage } from '../../i18n'
import { Composer } from '../../components/Conversation/Composer'
import { Decisions } from '../../components/Conversation/Decisions'
import { ReviewPage } from '../Review/ReviewPage'
import { InspirationMessage, InspirationHistory, splitInspirations } from '../../components/Inspiration/Inspiration'
import { FullCompare } from '../Compare/FullCompare'
import { ComparePage } from '../Compare/ComparePage'
import { ChapterGrant } from '../../components/Grant/ChapterGrant'
import { MarketSuggestions } from '../../components/Plan/MarketSuggestions'
import { StoryPlan } from '../../components/Plan/StoryPlan'
import { MethodNotice, MethodPicker } from '../../components/Methods/MethodPicker'
import { HistoryList, JobProgress } from '../../components/Progress/JobProgress'
import { useWorkspace } from '../../stores/workspace'
import { Manuscript, FirstDraft } from '../../components/Manuscript/Manuscript'
import { DraftCopies } from '../../components/Manuscript/DraftCopies'
import { useDraft } from '../../hooks/useDraft'
import { useTools } from '../../router/useTools'
import { readWorkspace } from '../../services/workspaces'
import { download, export_work } from '../../utils/files'
import { useHistory } from '../../hooks/useJob'
import type { Project, Span } from '../../types/workspace'
import { PassageComposer, type Quotation } from '../../components/Conversation/PassageComposer'
import { VersionPanel } from '../History/VersionPanel'
import { ReadAll } from '../../components/Chapters/ReadAll'
import './writing.css'
import './conversation.css'
import './book.css'
import { ReplyActions } from '../../components/Conversation/ReplyActions'
import { OutcomePanel, ReadingSize, useOutcomes } from '../../components/Outcomes/Outcomes'
import './director.css'
import './readingDesk.css'
import './dialogue.css'

function Example({ initial = false }: { initial?: boolean }) {
  const { t } = useLanguage()
  const { busy, save, run, data: { project } } = useWorkspace()
  const idea = 'Ten years later, on the last ferry home, she received a letter she had mailed to herself.'
  return <Button className={initial ? 'starter' : 'accent'} disabled={busy} onClick={() =>
    !project ? run('chat', { sample: idea }) : save({ kind: 'create', title: 'A Letter Ten Years Late', idea })}>
    {initial ? <><RiBookOpenLine />{t('体验示例故事', 'Try a sample story')}</> : t('另开示例', 'Open a sample')}
  </Button>
}

function Messages({ project, newSession, pick, files, batches, link }: {
  batches: SentBatch[]; link: ReviewLink
  project: Project; newSession: boolean; pick?: (s: string) => void; files: ReturnType<typeof useOutcomes>
}) {
  const { t } = useLanguage()
  const turns = useMemo(() => threads(project, batches), [project, batches])
  const { anchors, pending } = useSentTurns(project, batches)
  function render(message: Project['messages'][number]) {
    return <Fragment key={message.id}>
      {message.author === 'director' ? <>
        <div className="label directorName">{pick ? <BrandMark /> : <RiQuillPenLine />}<span>{t('创作总监', 'Story director')}</span></div>
        <DirectorReply id={message.id} text={message.text} at={message.at}
          latest={!newSession && message === project.messages.at(-1)}
          pick={!newSession && message === project.messages.at(-1) ? pick : undefined}>
          <ReplyActions at={message.at} text={message.text} saved={files.hasReply(message.id)} pending={files.loading || files.saving}
            store={() => void files.saveReply(message.id, message.text)}
            rethink={pick && !newSession && message === project.messages.at(-1) ? () => pick(t('请再换一个方向，给我一个不同于上次的故事走向。', 'Suggest a different direction for the story.')) : undefined} />
        </DirectorReply>
      </> : <>
        {message.attachments?.length && message.text === attachmentOnly
          ? <span id={message.id} /> : <InspirationMessage text={message.text} id={message.id} />}
        <Attachments items={message.attachments} project={project.id} />
        <MessageTime mine at={message.at} label={t('已送达', 'Delivered')} />
      </>}
    </Fragment>
  }
  return <>
    {turns.map(({ messages, pins, group }, index) => <Fragment key={messages[0].id}>
      {index > 0 && messages[0].session_id !== turns[index - 1].messages[0].session_id &&
        <p className="session">{t('新会话', 'New conversation')}</p>}
      {anchors.has(messages[0].id) && <SentNotes project={project} record={anchors.get(messages[0].id)!} link={link} />}
      {group && messages.length > 1 ? <Disclosure className="groupReply">
        <Summary><RiQuillPenLine />{t('总监给出了 ', 'Director · ')}{pins.size}{t(' 处改写建议', ' suggested edits')}
          {messages.length > pins.size && <small>{t('含 ', 'Including ')}{messages.length - pins.size}{t(' 次重改', ' rewrites')}</small>}
          <MessageTime at={messages.at(-1)?.at} label={t('最后回复', 'Last reply')} />
          <Chevron />
        </Summary>
        {messages.map(render)}
      </Disclosure> : messages.map(render)}
    </Fragment>)}
    {pending.map(record => <SentNotes key={record.id} project={project} record={record} link={link} />)}
    {newSession && <p className="session">{t('新会话', 'New conversation')}</p>}
    <Decisions project={project} />
  </>
}

function CopyChapter({ text }: { text: string }) {
  const { t } = useLanguage()
  const { guest } = useWorkspace()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])
  return <Button title={copied ? t('已复制', 'Copied') : t('复制正文', 'Copy text')} aria-label={copied ? t('已复制', 'Copied') : t('复制正文', 'Copy text')}
    disabled={!text.trim()} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setCopied(true) }
      catch { guest?.warn(t('浏览器未允许复制，请选中文字手动复制。', 'Select the text and copy it manually. Clipboard access is blocked.')) }
    }}>
    {copied ? <RiCheckLine /> : <RiFileCopyLine />}
  </Button>
}

function ExportButton({ project }: { project: Project }) {
  const { t } = useLanguage()
  const [error, setError] = useState('')
  const [active, setActive] = useState(false)
  const { refresh } = useWorkspace()
  async function exportCurrent() {
    setActive(true)
    setError('')
    try {
      const latest = (await readWorkspace(project.id)).project!
      if (latest.revision.id !== project.revision.id) {
        await refresh()
        setError(t('已保存的稿件有变化，请核对后重试。', 'Your saved draft changed. Check it and try again.'))
      } else await download(latest.title, export_work(latest.revision))
    } catch {
      setError(t('导出失败，请重试。', 'Export failed. Try again.'))
    } finally {
      setActive(false)
    }
  }
  return <>
    <Button data-action="export" aria-label={t('导出当前正文', 'Export current draft')} title={t('导出当前正文', 'Export current draft')} disabled={active} onClick={exportCurrent}>
      <RiDownloadLine /><span className="pc">{t('导出', 'Export')}</span>
    </Button>
    {error && <div role="alert" className="notice">{error}<Button onClick={() => setError('')}>{t('关闭', 'Close')}</Button></div>}
  </>
}

const SkillsPage = lazy(() => import('../Skills/SkillsPage'))

export function WorkspacePage() {
  const { mood, t } = useLanguage()
  const { guest, commission, inspirations, data: { project, active_job_id }, busy, save, run, draft, edit, openingText, receiveTrialPassage } = useWorkspace()
  const { history, selected, select, error, load } = useHistory()
  const [progressReady, setProgressReady] = useState(false)
  const progress = useRef<HTMLElement>(null)
  const [planPress, setPlanPress] = useState<{ pointerId: number; height: number }>()
  // In short threads there is no scroll range to absorb the first progress card.
  // Enable the action below it only once history and the initial card have settled.
  const loadingProgress = !guest && !!project && ((!history && !error) || (!!selected && !progressReady))
  const [naming, setNaming] = useState(false)
  const [title, setTitle] = useState('')
  const trialAt = guest ? guest.trial.startedAt : project ? notes(project.id).get('trialAt') : undefined
  const trialReply = project && (guest ? guest.reply : notes(project.id).get('trialReply'))
  const files = useOutcomes(guest ? null : project, trialReply || undefined)
  const [aux, setAux] = useState<'versions' | 'read'>()
  const viewing = files.selected !== null || !!aux
  const [layout, setLayout] = useState<'both' | 'reading' | 'conversation'>('both')
  const foldPaper = useRef<HTMLButtonElement>(null)
  const restorePaper = useRef<HTMLButtonElement>(null)
  const [selection, setQuote] = useState<Quotation>()
  const quote = guest && !guest.trial.passage ? undefined : selection
  const [sent, setSent] = useState<{selection: Quotation; job: string; before?: string}>()
  function versions() { files.close(); setAux('versions') }
  function returnToPage() {
    setAux(undefined)
    files.close()
    setLayout(current => current === 'conversation' ? 'both' : current)
  }
  const [running, setRunning] = useState(false)
  const discussion = useRef<HTMLTextAreaElement>(null)
  const [records, setRecords] = useState(false)
  const [planId, setPlanId] = useState('')
  const [session, setSession] = useState({ number: 0, after: '' })
  const [unread, setUnread] = useState(false)
  const pane = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const lastTop = useRef(0)
  const latest = project?.messages.at(-1)
  const manuscript = useDraft()
  const [activeOpinion, focusOpinion] = useState<ReviewLink['active']>()
  const reviewControl = useRef<ReviewLink['control']['current']>(null)
  const link: ReviewLink = {
    active: activeOpinion, control: reviewControl,
    select(group, pin, open) {
      if (open) {
        follow.current = false
        setRecords(false)
        setPlanId('')
        showChat()
      }
      focusOpinion({ group, pin })
    },
    close(group) { focusOpinion(value => value?.group === group ? undefined : value) },
  }
  const register = useAccess()?.register
  useLayoutEffect(() => {
    if (!register || (!manuscript.edit && !draft && !(naming && title))) return
    const copy = manuscript.edit
    register({
      save: copy && !manuscript.conflict && !busy && !draft && !title ? () => manuscript.submit() : undefined,
      discard: async () => {
        if (copy) await manuscript.discardAll()
        edit('')
      },
    })
    return () => register()
  }, [register, manuscript, busy, draft, edit, naming, title])
  const { visit, params } = useTools()
  const location = useLocation()
  const navigate = useNavigate()
  const skills = location.hash === '#skills'
  const closeSkills = () => navigate({ search: location.search, hash: '' }, { replace: true })
  const openAsset = useEffectEvent(() => {
    files.open()
    const next = new URLSearchParams(params)
    next.delete('asset')
    navigate({ search: next.toString(), hash: location.hash }, { replace: true })
  })
  const asset = params.get('asset') === 'files' && project?.id === params.get('project_id') && !guest
  useLayoutEffect(() => {
    if (asset) openAsset()
  }, [asset])
  const hasText = !!project && (!!guest || project.revision.chapters.some(c => c.body.trim()))
  const [reading, setReading] = useState<{ report?: string; previous?: string }>()
  const [comparison, setComparison] = useState<{ id?: string; job?: string; report?: string }>()
  const [editorGrant, setEditorGrant] = useState(false)
  const singleCandidates = useMemo(() => {
    if (!project || guest) return []
    const grouped = new Set(receipts(project.id).map(ref => ref.job))
    return deskCandidates(project.candidates, active_job_id).filter(c => !grouped.has(c.job_id))
  }, [project, active_job_id, guest])
  const commissioned = project && commissionedCandidate(project, commission?.task)
  const revision = project && revisionVersions(project, commission?.task)
  const candidate = project?.candidates.find(c => c.id === comparison?.id || c.job_id === comparison?.job) ??
    project?.candidates.findLast(c => c.parent_candidate_id && c.status === 'ready' &&
      c.base_id === project.revision.id) ??
    commissioned ??
    (revision?.latest.status === 'needs_revision' ? revision.latest : undefined) ??
    project?.candidates.find(c => c.job_id === active_job_id && c.scope === 'full' && c.status === 'ready') ??
    singleCandidates.at(-1)
  const approved = project?.plans.find(item => item.confirmed && !item.stale)
  const split = hasText || !!candidate || !!reading
  const lastPlan = project?.plans.at(-1)
  const showComparison = !reading && candidate && (!hasText || comparison?.id === candidate.id ||
    (comparison?.job === candidate.job_id && candidate.base_id === project?.revision.id &&
      candidate.span?.chapter_id === manuscript.chapter.id && !manuscript.dirty))
  const held = project?.holds?.some(h => h.target_id === candidate?.id && h.reason === 'recheck')
  const pending = project?.candidates.findLast(c => c.job_id === selected)
  const skippedMethod = project?.research.find(r =>
    r.job_id === selected && r.purpose === 'plan' && r.decision === 'skip')

  const [manual, setManual] = useState(() => (!!guest && !project && manuscript.dirty) ||
    (!!manuscript.firstSheet && !matchMedia('(max-width: 759px)').matches))
  const [proposalSlot, setProposalSlot] = useState<HTMLDivElement | null>(null)
  const [queueSlot, setQueueSlot] = useState<HTMLDivElement | null>(null)
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 759px)').matches)
  const [drawer, setDrawer] = useState(() => !!trialReply && narrow &&
    (!!openingText || new URLSearchParams(location.search).get('intent') === 'full'))
  const focused = split && !narrow && layout === 'reading'
  const paperFolded = split && !narrow && !viewing && layout === 'conversation'
  const hidden = split && (narrow ? !drawer : focused)
  useEffect(() => {
    const media = matchMedia('(max-width: 759px)')
    function resize() {
      // Across the drawer breakpoint controls must stay put as soon as they appear.
      setLayout('both')
      setNarrow(media.matches)
      const workspace = pane.current?.closest('.workspace')
      setDrawer(media.matches && !workspace?.querySelector('.revisionReading') && !!workspace?.querySelector(
        '.fullGrant button[aria-expanded=true], .fillGrant button[aria-expanded=true], .fillProgress:not([data-finished]), .quoteComposer'))
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing &&
        !document.querySelector('dialog[open],:popover-open')) {
        setDrawer(false)
        setLayout('both')
      }
    }
    media.addEventListener('change', resize)
    window.addEventListener('keydown', escape)
    return () => {
      media.removeEventListener('change', resize)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  const welcome = !split && !openingText && !latest && !records && !project?.idea && !selected && !project?.cards.length
  const sheetOpen = !split && manual
  const [sheetOpened, setSheetOpened] = useState(manual)
  const sheetButton = useRef<HTMLButtonElement>(null)
  function closeSheet() {
    setManual(false)
    setSheetOpened(true)
    sheetButton.current?.focus()
  }
  const writeByHand = () => { files.close(); setManual(true) }
  const plan = project?.plans.find(item => item.id === planId)
  const lastIdea = !latest ? project?.idea : session.after !== latest.id
    ? splitInspirations(project?.messages.findLast(msg => msg.author === 'author' && msg.session_id === latest.session_id)?.text ?? '').instruction
    : undefined

  const fillContext = !!plan?.confirmed || history?.items.some(item => item.id === selected && item.scope === 'fill')

  // A retry can resize the card even after it first became ready. Keep its space
  // through the native click, including a release outside the button to cancel.
  useLayoutEffect(() => {
    if (!planPress) return
    const { pointerId } = planPress
    let frame = 0
    function clear() { setPlanPress(undefined) }
    function release(event: PointerEvent) {
      if (event.pointerId === pointerId) frame = requestAnimationFrame(clear)
    }
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    window.addEventListener('blur', clear)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
      window.removeEventListener('blur', clear)
    }
  }, [planPress])

  function bottom() {
    if (pane.current) {
      pane.current.scrollTop = pane.current.scrollHeight
      lastTop.current = pane.current.scrollTop
    }
    follow.current = true
    setUnread(false)
  }

  function trackScroll(el: HTMLDivElement) {
    // The progress card can grow again before a scroll event from bottom() arrives.
    // Only a change in position can take the reader out of follow mode.
    if (follow.current && el.scrollTop === lastTop.current) return
    lastTop.current = el.scrollTop
    follow.current = el.scrollHeight - el.clientHeight - el.scrollTop <= 40.5
    if (follow.current) setUnread(false)
  }

  useLayoutEffect(() => {
    if (!pane.current || !content.current) return
    const observer = new ResizeObserver(() => { if (follow.current) bottom() })
    observer.observe(pane.current)
    observer.observe(content.current)
    // Progress and the saved chapter list can arrive between pointer events,
    // before ResizeObserver runs. Keep the actions below them under the pointer.
    const updates = new MutationObserver(() => {
      if (follow.current && pane.current?.scrollTop === lastTop.current) bottom()
    })
    updates.observe(content.current, { childList: true, subtree: true })
    return () => {
      updates.disconnect()
      observer.disconnect()
    }
  }, [welcome])

  useLayoutEffect(() => {
    if (content.current) content.current.style.minHeight = ''
    if (follow.current) bottom()
    else if (latest?.author === 'director') setUnread(true)
  }, [latest?.id, latest?.author])

  const historyVisible = records && !!history
  useLayoutEffect(() => {
    if (planId || records) {
      follow.current = false
      content.current?.querySelector(planId ? '.plan' : '.history')?.scrollIntoView({ block: 'start' })
    }
  }, [planId, records, historyVisible])

  function begin() {
    setPlanId('')
    setRecords(false)
    setEditorGrant(false)
    setDrawer(false)
    bottom()
  }

  function submittedCheck() {
    setComparison(undefined)
    begin()
    showChat()
  }

  function send(kind: 'chat' | 'plan') {
    // Replacing a tall progress card must not clamp scrollTop while reading old messages.
    if (content.current && pane.current) {
      trackScroll(pane.current)
      content.current.style.minHeight = content.current.offsetHeight + 'px'
    }
    setRecords(false)
    setPlanId('')
    void run(kind, kind === 'plan' && !draft.trim() && lastIdea ? { planIdea: lastIdea } : undefined)
  }
  function insertIdea(text: string) {
    if (guest?.trial.passage) return guest.warn(t('请先取消引用，再把这句话加到对话草稿。', 'Clear the quote before adding an idea.'))
    if (!draft.split('\n').includes(text)) {
      const next = draft.trim() ? draft + (draft.endsWith('\n') ? '' : '\n') + text : text
      if (guest && next.length > 1200) return guest.warn(t('加上这句会超过 1200 字。请先缩短草稿。', 'Shorten your draft to stay within 1,200 characters.'))
      edit(next)
    }
    discussion.current?.focus()
  }
  const editing = hasText && !reading && !showComparison
  const atBook = editing || !!(hasText && showComparison && candidate?.span)
  const canReuseIdea = (!split || editing) && !lastPlan && !!lastIdea
  const sessionTools = !guest && project && <>
    <Button title={t('新建会话', 'New chat')} data-action="new-chat" aria-label={t('新建会话', 'New chat')} disabled={busy}
      onClick={async () => {
        if (await save({ kind: 'session' })) {
          setSession(previous => ({ number: previous.number + 1, after: latest?.id ?? '' }))
          setRecords(false)
          setPlanId('')
          bottom()
        }
      }}><RiAddLine /><span className="pc">{t('新建会话', 'New chat')}</span></Button>
    <Button title={t('任务记录', 'Activity')} data-action="activity" aria-label={t('任务记录', 'Activity')} aria-expanded={records}
      onClick={() => { if (split) showChat(); setRecords(!records); setPlanId(''); void load(1, !records) }}>
      <RiHistoryLine /><span className="pc">{t('任务记录', 'Activity')}</span>
    </Button>
  </>
  const references = [
    ...files.references,
    ...(project?.decisions.filter(d => d.active && d.scope === 'project')
      .map(d => ({ title: t('作者约定 · ', 'Author’s notes · ') + d.content, text: d.content })) ?? []),
    ...(project?.revision.chapters.filter(c => c.body.trim())
      .map((c, i) => ({ title: t('正文 · ', 'Draft · ') + (c.title || t('第 ', 'Chapter ') + (i + 1) + t(' 章', '')), text: c.body })) ?? []),
  ]
  function stop() {
    progress.current?.querySelector<HTMLButtonElement>('[data-stop-job]')?.click()
    requestAnimationFrame(() => progress.current?.scrollIntoView({ block: 'nearest' }))
  }
  function requestPassage(span: Span, mode: Quotation['mode'], previous?: string, suggestion?: string) {
    returnToPage()
    setReading(undefined)
    setComparison(undefined)
    setRecords(false)
    setPlanId('')
    if (guest) {
      const { start, end, text } = span
      guest.setPassage({ start, end, text, mode, instruction: '', body: manuscript.chapter.body })
    }
    setQuote({ original: span, span, mode, previous, suggestion })
    showChat()
    bottom()
  }
  const resumePassage = useEffectEvent(() => {
    // Temporary quotations are restored in the manuscript's multi-selection composer.
    const trial = guest ? undefined : receiveTrialPassage()
    if (!trial || !project) return
    const { revision } = project
    const chapter = revision.chapters[0]
    const { start, end, text, mode, instruction, body } = trial
    // Validate the complete saved opening as well as the exact UTF-16 range.
    // Searching for matching words would move a repeated sentence to its first occurrence.
    if (!chapter) return
    const valid = revision.chapters.length === 1 && !revision.initial_placeholder && chapter.body === body &&
      Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= body.length &&
      !!text.trim() && !/[\ud800-\udfff]/u.test(text) && body.slice(start, end) === text
    const span = { chapter_id: chapter.id, revision_id: revision.id, start, end, text }
    setQuote({ original: span, span, mode,
      trial: { instruction, valid, context: trial.context, draftOnly: !!guest || trial.draftOnly } })
    showChat()
  })
  useEffect(() => { resumePassage() }, [])
  const currentSelection = sent?.selection.span
  const canRevisit = currentSelection && currentSelection.revision_id === project?.revision.id &&
    currentSelection.chapter_id === manuscript.chapter.id && !manuscript.dirty && selected === sent?.job
  const highlight = quote?.trial && !quote.trial.valid ? undefined :
    quote?.span ?? (canRevisit && (running || sent?.selection.mode === 'discuss') ? currentSelection : undefined)
  const previewQuote: Quotation | undefined = showComparison && candidate.span && !candidate.parent_candidate_id &&
    candidate.status === 'ready' && !held && !manuscript.dirty && candidate.base_id === project?.revision.id &&
    candidate.span.chapter_id === manuscript.chapter.id && !notes(project.id).get('issue.' + candidate.job_id)
    ? { original: candidate.span, span: candidate.span, mode: 'edit', previous: candidate.job_id } : undefined
  const activeQuote = quote ?? previewQuote
  const composer = activeQuote && project ? <PassageComposer
    key={[activeQuote.original.chapter_id,activeQuote.original.start,activeQuote.original.end,
      activeQuote.mode,activeQuote.previous].join('.')}
    project={project} quote={activeQuote} change={setQuote}
    blocked={manuscript.dirty || !!manuscript.copies.length || running ||
      manuscript.chapter.id !== activeQuote.span.chapter_id}
    close={() => {
      guest?.setPassage(undefined)
      setQuote(undefined); setSent(undefined)
      if (previewQuote) setComparison(undefined)
      if (narrow) setDrawer(false)
    }}
    submitted={(selection, job) => {
      setSent({ selection, job, before: latest?.id })
      setQuote(undefined)
      begin()
      if (selection.mode === 'edit') setComparison({ job })
      else showChat()
    }} /> : <Composer input={discussion} initial={welcome} manuscript={atBook} fill={fillContext} hasHistory={!!project && history?.pagination.total_items !== 0}
    onSend={() => send('chat')} stop={running ? stop : undefined} refs={references} pick={insertIdea}
    example={welcome && !manual ? guest ? <Button className="starter"
      onClick={() => insertIdea('Ten years later, a letter in my own handwriting found its way back to town.')}>
      <RiBookOpenLine />{t('填入示例开头', 'Try a sample opening')}</Button> : <Example initial /> : undefined}
    blocked={manuscript.dirty || !!manuscript.copies.length} started={begin} />
  const backLabel = reading ? t('试读', 'Read-through') : showComparison ? t('候选稿', 'Proposal') : hasText ? t('正文', 'Draft') : manual ? t('手稿', 'Manuscript') : t('对话', 'Chat')
  const focusToggle = split && !narrow && <Button className="icon focusReading" aria-label={focused ? t('退出专注阅读', 'Exit focus mode') : t('专注阅读', 'Focus mode')}
    title={focused ? t('恢复对话与阅读', 'Show chat and draft') : t('放大阅读区，收起总监', 'Expand reading and hide chat')} aria-pressed={focused}
    aria-controls="studio-conversation" onClick={() => setLayout(focused ? 'both' : 'reading')}>
    {focused ? <RiFullscreenExitLine /> : <RiFullscreenLine />}</Button>
  const proposal = showComparison && candidate.scope === 'full'
  const readingLayout = split && !narrow && <div className="readingLayout">
    {focusToggle}
    <Button className="icon" ref={foldPaper} aria-label={t('收起正文栏', 'Hide draft')} title={t('收起正文栏，专心对话', 'Hide draft and focus on chat')}
      aria-controls="studio-reading" aria-expanded={!paperFolded} onClick={() => {
        setLayout('conversation')
        requestAnimationFrame(() => restorePaper.current?.focus({ preventScroll: true }))
      }}><RiLayoutRightLine /></Button>
  </div>
  const pageTabs = (label: string, onVersion = false) => <div className="pageTools" role="group" aria-label={t('切换阅读内容', 'Reading tabs')}>
    {proposal && !onVersion ? <>
      {(hidden || narrow) && <ProjectMenu />}
      <h1 className="proposalName cut" title={project?.title}>{project?.title}</h1>
      <small className="narrowProposal">{commissioned?.id === candidate.id ? t('待采纳', 'Pending') :
        revision && candidate.job_id === revision.origin.job_id && candidate.status === 'needs_revision'
          ? t('未通过', 'Not approved') : t('候选稿', 'Proposal')}</small>
      {hidden && <Button className="icon" data-action="show-chat" aria-label={t('创作总监', 'Story director')}
        title={t('展开创作总监', 'Show director')} aria-controls="studio-conversation" onClick={showChat}><RiChat3Line /></Button>}
    </> : onVersion ? <Button onClick={returnToPage}>{label}</Button> : <span aria-current="page">{label}</span>}
    <Button className="fileEntry" aria-label={t('创作成果', 'Files')} title={t('创作成果', 'Files')} onClick={() => { setAux(undefined); files.open() }}>
      {proposal && !onVersion ? <><RiFolderOpenLine /><span>{t('创作成果', 'Files')}</span></> : t('创作成果', 'Files')}{files.count > 0 && <small>{files.count}</small>}</Button>
    {hasText && (onVersion ? <span aria-current="page">{t('版本', 'Versions')}</span> :
      <Button className="versionEntry" aria-label={t('版本', 'Versions')} title={t('版本', 'Versions')} onClick={versions}>
        {proposal ? <RiHistoryLine /> : t('版本', 'Versions')}</Button>)}
    {project && !guest && <ProjectTools />}
    <ReadingSize size={files.size} setSize={files.setSize} />
    {proposal && !onVersion && readingLayout}
  </div>
  const fileHeading = split && !narrow && <div className="fileProject">
    {hidden && <ProjectMenu />}<span className="cut">{project?.title}</span>{focusToggle}
  </div>
  function showChat() {
    if (narrow) setDrawer(true)
    else if (focused) setLayout('both')
  }
  // A sidebar selection can arrive while the mobile director drawer is closed.
  const countIdeas = inspirations.manual.length
  const priorIdeas = useRef(0)
  const focusIdeas = useEffectEvent(() => {
    if (narrow && viewing) returnToPage()
    if (narrow && !split) setManual(false)
    if (split) showChat()
    requestAnimationFrame(() => discussion.current?.focus({ preventScroll: true }))
  })
  useEffect(() => {
    if (countIdeas > priorIdeas.current) focusIdeas()
    priorIdeas.current = countIdeas
  }, [countIdeas])
  function showReading() {
    setDrawer(false)
    returnToPage()
  }
  return <><div inert={skills} data-local-draft={guest ? true : undefined} data-writing-scene={mood} data-reading-size={files.size} className={'workspace writing' + (split ? ' split' : '') + (hidden ? ' folded' : '') +
    (paperFolded ? ' paperFolded' : '') + (focused ? ' focusReadingDesk' : '') + (!split ? ' letterDesk' + (welcome ? ' arriving' : ' conversing') : '') +
    (!split && (sheetOpen || viewing) ? ' withSheet' : '') + (viewing ? ' viewingFiles' : '') + (atBook ? ' bookDesk' : '')}>
    <div className={proposal ? 'desk proposalDesk' : 'desk'} id="studio-reading" inert={paperFolded || split && (drawer || viewing) || (sheetOpen || viewing) && narrow}>
      {!proposal && <Header showMenu={!split || hidden || narrow}>
        {atBook && <RiBook2Line className="bookIcon" aria-hidden />}
        {project ? <span className="crumb cut" title={project.title}>{project.title}</span>
          : guest ? <span className="crumb cut">{t('新作品', 'New story')}</span> : <Button title={t('修改项目名', 'Rename story')} disabled={!!openingText} className="crumb" onClick={() => setNaming(!naming)}>
            {t('新作品', 'New story')}<RiEdit2Line /></Button>}
        {split && !atBook && <small className="muted stage">{reading ? t('独立试读', 'Reader feedback') : t('只读候选', 'Read-only proposal')}</small>}
        <div className="actions">
          {project && guest && <>
            <small className="saved">{t('本页暂存', 'This tab only')}</small>
            <CopyChapter text={manuscript.chapter.body} />
            <Button className="accent guestKeep" onClick={guest.keep} disabled={busy}>
              {guest.trial.full && !quote ? t('核对委托', 'Review brief') : t('保存作品', 'Save story')}
            </Button>
          </>}
          {project && !guest && <>
            {hasText && !showComparison && !manuscript.dirty && !manuscript.copies.length && <small className="saved">{t('已保存', 'Saved')}</small>}
            {hasText && !showComparison && !reading && <Button title={t('试读', 'Read-through')} aria-label={t('试读', 'Read-through')}
              className="accent readEntry" disabled={busy || manuscript.dirty || !!manuscript.copies.length}
              onClick={() => setReading({})}><RiGlassesLine />{t('试读', 'Read-through')}</Button>}
            {(hasText || project.history.length > 1) &&
              <Button title={t('完整历史版本与作品记录', 'Version history and activity')} aria-label={t('历史版本', 'History')} onClick={() => visit('history')}><RiTimeLine /></Button>}
            {hasText && <ExportButton project={project} />}
            {!split && sessionTools}
          </>}
          {hidden && <Button title={t('展开创作总监', 'Show director')} data-action="show-chat" aria-label={t('创作总监', 'Story director')} aria-controls="studio-conversation"
            aria-expanded={false} onClick={showChat}><RiChat3Line />{!narrow && <span>{t('创作总监', 'Story director')}</span>}</Button>}
          {!split && <>
            {project && !viewing && !sheetOpen && <Button className="fileEntry" onClick={() => files.open()}
              aria-label={t('创作成果', 'Files')} title={t('查看本作全部创作成果', 'View all story files')}><RiFolderOpenLine /><span>{t('创作成果', 'Files')}</span>
              {files.count > 0 && <small>{files.count}</small>}</Button>}
            <Button className="sheetToggle" ref={sheetButton} aria-expanded={manual} disabled={!!openingText}
              title={manual ? t('收起手稿', 'Hide draft') : t('打开手稿', 'Open draft')} onClick={manual ? closeSheet : writeByHand}>
              {manual ? <><RiLayoutRightLine />{t('收起手稿', 'Hide draft')}</> : sheetOpened ? <><RiLayoutRightLine />{t('展开手稿', 'Show draft')}</>
                : <><RiDraftLine />{t('自己动笔', 'Write by hand')}</>}{manuscript.dirty && <i aria-label={t('未保存', 'Unsaved')} />}
            </Button>
          </>}
          {readingLayout}
        </div>
      </Header>}
      {split && pageTabs(backLabel)}
      {project && !guest && !(showComparison && held) && <MethodNotice project={project} />}
      {naming && <form className="row namebar" onSubmit={event => {
        event.preventDefault()
        if (title.trim()) void save({ kind: 'create', title: title.trim(), idea: '' })
      }}>
        <Input autoFocus aria-label={t('项目名称', 'Story title')} placeholder={t('项目名称', 'Story title')} value={title}
          maxLength={70} onChange={event => setTitle(event.target.value)} />
        <Button className="primary" disabled={!title.trim() || busy}>{t('保存', 'Save')}</Button>
        <Button type="button" className="accent" onClick={() => setNaming(false)}>{t('取消', 'Cancel')}</Button>
      </form>}
      {reading && project ? <ReviewPage key={reading.previous || reading.report || 'review'}
        project={project} history={history} chapter={manuscript.saved.id} initial={reading.report} previous={reading.previous}
        close={() => setReading(undefined)} begin={begin} />
        : showComparison && project && candidate.scope === 'full' ? <FullCompare key={candidate.id + candidate.revision_id} size={files.size}
        desk={{ queueSlot, proposalSlot, showChat: () => { setPlanId(''); showChat() }, showReading }}
        project={project} candidate={candidate} blocked={manuscript.dirty || !!manuscript.copies.length}
        demo={history?.items.some(job => job.id === candidate.job_id && job.mode === 'demo')}
        back={hasText ? () => setComparison(undefined) : undefined} close={() => setComparison(undefined)}
        reportId={comparison?.report} submitted={submittedCheck}
        report={id => setReading({ report: id })} />
        : showComparison && candidate && project ? <ComparePage key={candidate.id}
          pickAlternative={id => setComparison({ id })}
          revise={span => requestPassage(span, 'edit', candidate.job_id)}
          discuss={(span, suggestion) => requestPassage(span, 'discuss', candidate.job_id, suggestion)}
        reread={id => { setComparison(undefined); setReading({ previous: id }) }} submitted={submittedCheck}
        project={project} candidate={candidate} blocked={manuscript.dirty || !!manuscript.copies.length}
        back={hasText ? () => setComparison(undefined) : undefined} />
        : hasText && project ? <>
          {candidate && <div className="spread chapterPanel">
            <span>{candidate.base_id !== project.revision.id ? t('底稿已变化，候选仅供对照', 'The draft changed. Compare only.') :
              held ? t('候选待复核，暂停采纳', 'Review required before accepting') :
              candidate.status === 'ready' ? t('新候选待采纳，正文未变', 'New proposal ready. Draft unchanged.') : candidate.scope === 'full' ? t('整稿尚未交付，正文未变', 'Full story pending. Draft unchanged.') : t('候选待修，正文未变', 'Revision pending. Draft unchanged.')}</span>
            <Button className="accent" onClick={() => setComparison({ id: candidate.id })}>{candidate.parent_candidate_id
              ? t('查看候选副本', 'View proposal') : candidate.scope === 'full' ? t('查看整篇', 'Read story') : t('对照本章', 'Compare chapter')}</Button>
          </div>}
          <Manuscript project={project} draft={manuscript} queueSlot={queueSlot} link={link} highlight={highlight}
            conversation={visible => {
              if (visible) {
                setRecords(false)
                setPlanId('')
                showChat()
                bottom()
              } else showReading()
            }}
            onReadAll={() => { files.close(); setAux('read') }}
            write={approved && !candidate ? () => { setEditorGrant(true); setPlanId(''); showChat(); bottom() } : undefined} />
        </>
        : !sheetOpen && <DraftCopies draft={manuscript} resume={writeByHand} />}
    </div>
    {split && drawer && <div className="shade" aria-hidden onClick={() => setDrawer(false)} />}
    {welcome ? <section id="studio-conversation" className="welcome scroll" inert={(sheetOpen || viewing) && narrow}>
      <div className="startInner">
        <WelcomeSwallow />
        <h1>{t('今天，想写点什么？', 'What would you like to write today?')}</h1>
        {composer}
        <CommissionLink />
        {project && !guest && <MethodPicker key={session.number} />}
      </div>
    </section> : <section className="talkOnly" id="studio-conversation" inert={hidden || (sheetOpen || viewing) && narrow}>
      {split && <header className="directorTop">
        {!hidden && !narrow && <ProjectMenu />}
        <RiQuillPenLine /><strong>{t('创作总监', 'Story director')}</strong>
        {!atBook && <small className="muted">{fillContext || commission ? t('对话为演示', 'Demo chat') : t('本机演示', 'Local demo')}</small>}
        <div className="actions">{sessionTools}</div>
        {paperFolded ? <Button ref={restorePaper} className="restorePaper" aria-label={t('展开正文栏', 'Show draft')}
          title={t('展开正文栏', 'Show draft')} aria-controls="studio-reading" aria-expanded={false} onClick={() => {
            setLayout('both')
            requestAnimationFrame(() => foldPaper.current?.focus({ preventScroll: true }))
          }}><RiLayoutRightLine />{t('展开', 'Show ')}{backLabel}</Button> :
          <Button className="icon" aria-label={t('收起总监', 'Hide director')} title={t('收起总监', 'Hide director')} aria-controls="studio-conversation"
            aria-expanded={!hidden} onClick={() => narrow ? setDrawer(false) : setLayout('reading')}>
            {!narrow ? <RiSideBarLine /> : <RiCloseLine />}</Button>}
      </header>}
      <div className="thread scroll" ref={pane} onScroll={event => {
        // Scrolling to history can itself hit the bottom before the progress card expands.
        // Keep the chosen row in place while the author is browsing tasks.
        if (!records) trackScroll(event.currentTarget)
      }}>
        <div className="talkContent" ref={content}>
          {trialReply && project && !records && !session.after && (guest ? <>
            {!guest.trial.materialOnly && project.idea !== attachmentOnly && <p className="msg">{project.idea}</p>}
            <InspirationHistory references={guest.trial.initialIdeas} />
            <Attachments items={guest.initialFiles} />
            <MessageTime mine at={trialAt} label={t('本机输入', 'Your message')} />
            <div className="label directorName"><BrandMark /><span>{t('创作总监', 'Story director')}</span></div>
            <DirectorReply text={trialReply} at={trialAt} latest guest />
            <MessageTime at={trialAt} label={t('本机试写', 'Local preview')} />
            {guest.suggestion && <div className="directions">
              <Button className="guestSuggestion" disabled={busy} onClick={() => insertIdea(guest.suggestion)}>
                {guest.suggestion}<RiArrowRightUpLine />
              </Button>
            </div>}
          </> : <Disclosure className="originalIdea trialHistory" open={!latest}>
            <Summary>{t('开篇 · 总监建议', 'Opening · Director’s notes')}</Summary>
            {project.idea !== attachmentOnly && <p className="msg">{project.idea}</p>}
            <InspirationHistory trialProject={project.id} />
            <Attachments items={readFiles(project.id, 'trialAttachments')} project={project.id} />
            <MessageTime mine at={trialAt} label={t('本机输入', 'Your message')} />
            <p className="reply">{trialReply}</p>
            <MessageTime at={trialAt} label={t('本机试写', 'Local preview')} />
          </Disclosure>)}
          {openingText && <>
            <div className="msg">{openingText}</div>
            <div className="label" role="status"><BrandMark />{t('总监正在读你的开头…', 'The director is reading your opening…')}</div>
          </>}
          {project && !guest && <ProposalArchive project={project} />}
          {project && !guest && <Messages project={project} files={files} link={link} batches={manuscript.sentBatches} pick={!split || editing ? insertIdea : undefined} newSession={session.after === latest?.id} />}
          {editing && !quote && !latest && !project?.idea && !records && !selected && !plan && <div className="chapterPrompt">
            <h3>{t('这一章，想聊点什么？', 'What should we explore in this chapter?')}</h3>
            {[t('下一段怎么接得更自然？', 'How could the next paragraph flow more naturally?'), t('我想给结尾留一点悬念。', 'Leave a little suspense at the end.')].map(line =>
              <Button key={line} onClick={() => insertIdea(line)}>{line}<RiArrowRightUpLine /></Button>)}
          </div>}
          {project && !trialReply && !latest && project.idea && <section className="originalIdea">
            <span className="label"><RiLightbulbLine />{t('故事起点', 'Story idea')}</span>
            <p className="reply">{project.idea}</p>
          </section>}
          {records && history && <HistoryList project={project ?? undefined}
            history={history} selected={selected} select={select} load={load} />}
          {error && <p role="alert">{error}<Button onClick={() => load(1, true)}>{archiveSync ? t('重试任务记录', 'Retry activity') : t('重新读取任务记录', 'Reload activity')}</Button></p>}
          {project && selected && <JobProgress key={selected + (pending?.status ?? '')} project={project} id={selected}
            compact={(!split || editing || !!candidate?.span) && !records}
            ref={progress} onRunningChange={setRunning} heldHeight={planPress?.height} onReadyChange={setProgressReady}
            showCandidate={(id, report) => {
              showReading(); setReading(undefined); setComparison({ id, report })
            }}
            showReport={manuscript.dirty || reading ? undefined : report => {
              showReading(); setComparison(undefined); setReading({ report })
            }}
            showPlan={id => {
              if (history?.items.find(item => item.id === selected)?.scope === 'fill') setPlanId(id)
              else files.openPlan(id)
            }} historyOpen={records} onChange={() => {
              if (pending?.scope === 'full') setComparison(undefined)
              void load(history?.pagination.page ?? 1)
            }} />}
          {proposal && <div className="proposalThread" ref={setProposalSlot} />}
          {records && pending && pending.scope !== 'full' && hasText && <Button className="secondary" onClick={() => {
            showReading(); setComparison({ id: pending.id })
          }}>{t('查看候选稿', 'View proposal')}</Button>}
          {project && (plan || skippedMethod) && <div className="plan">
            {skippedMethod && <div role="status" className="note">
              {skippedMethod.reason}
              <Button className="accent" onClick={() => visit('sources')}>{t('核对研究记录', 'Check research notes')}</Button>
            </div>}
            {plan && <StoryPlan key={plan.id} plan={plan}
              project={project} chapterId={manuscript.saved.id}
              readonly={history?.items.some(item => item.id === selected && item.scope === 'full')}
              blocked={manuscript.dirty || !!manuscript.copies.length}
              start={() => { begin(); showChat() }} close={() => { setPlanId(''); bottom() }} />}
          </div>}
          {!plan && !approved && project?.plans.some(p => p.confirmed && p.stale) &&
            <p className="note">{t('已确认的构思所用资料已停用，请重新整理构思。现稿保留。', 'A source for this outline is no longer available. Revisit the outline. Your draft is safe.')}</p>}
          {project && !plan && !candidate && !manual && approved &&
            <ChapterGrant key={approved.id + manuscript.saved.id + editorGrant} project={project}
              draft={manuscript} initial={editorGrant} start={begin} reset={() => setEditorGrant(false)} />}
          {lastPlan && !plan && !records && <Button className="latestPlan" title={t('查看构思', 'View outline')} onClick={() => files.openPlan(lastPlan.id)}>
            <RiFileTextLine /><span><strong>{t('完整故事构思', 'Story outline')}</strong>
              <small>{lastPlan.outline.length}{t(' 章 · ', ' chapters · ')}{lastPlan.styles.length}{t(' 种文风 · ', ' styles · ')}{lastPlan.stale ? t('待复核', 'Review needed') : lastPlan.confirmed ? t('已确认', 'Confirmed') : t('待确认', 'Awaiting confirmation')}</small></span>
            <RiArrowRightUpLine />
          </Button>}
          {!quote && canRevisit && sent?.selection.mode === 'discuss' && latest?.author === 'director' &&
            latest.id !== sent.before && !running && !showComparison &&
            <Button className="secondary toPassage" onClick={() => requestPassage(currentSelection, 'edit', sent.selection.previous)}>{t('按这个方向改写选段', 'Rewrite the passage this way')}<RiArrowRightUpLine /></Button>}
          {project && !guest && !plan && !quote && <MethodPicker key={session.number} />}
          {project && !guest && !plan && !lastPlan && <MarketSuggestions project={project} />}
          {!guest && !openingText && !quote && !showComparison && !plan && (!manual || split) && (draft.trim() || canReuseIdea) && <div className="row suggestions">
            <Button className="secondary" disabled={busy || (!draft.trim() && !canReuseIdea) || loadingProgress}
              title={canReuseIdea && !draft.trim() ? t('用上条想法整理故事构思', 'Build an outline from my last idea') : undefined}
              onPointerDown={event => {
                if (event.isPrimary && event.button === 0 && !event.currentTarget.disabled && progress.current) {
                  setPlanPress({ pointerId: event.pointerId, height: progress.current.getBoundingClientRect().height })
                }
              }} onClick={() => send('plan')}>
              {(!split || editing) && <RiFileTextLine />}{t('整理故事构思', 'Build outline')}
            </Button>
            {split && !editing && <Example />}
          </div>}
        </div>
      </div>
      <div className="dock">
        {unread && <Button className="secondary newReply" onClick={bottom}>{t('有新回复', 'New reply')}<RiArrowDownLine /></Button>}
        <div className="queueSlot" ref={setQueueSlot} />
        {composer}
      </div>
    </section>}
    {sheetOpen && <aside className="firstSheet" inert={viewing} aria-label={t('手稿', 'Manuscript')} onKeyDown={e => {
      if (e.key === 'Escape' && !e.nativeEvent.isComposing) closeSheet()
    }}>
      {project ? pageTabs(t('手稿', 'Manuscript')) : <div className="pageTools"><span>{t('手稿', 'Manuscript')}</span>
        <ReadingSize size={files.size} setSize={files.setSize} /></div>}
      <DraftCopies draft={manuscript} resume={writeByHand} />
      <FirstDraft draft={manuscript} close={closeSheet} />
    </aside>}
    {aux && project && !files.selected && <aside className="sideFiles readerAux" aria-label={aux === 'versions' ? t('稿件版本', 'Versions') : t('全文阅读', 'Full text')}
      onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented && !e.nativeEvent.isComposing) {
        e.stopPropagation(); returnToPage()
      } }}>
      {fileHeading}
      {aux === 'versions' ? <>
        {pageTabs(backLabel, true)}
        <VersionPanel project={project} chapter={manuscript.chapter.id}
          blocked={manuscript.dirty || !!manuscript.copies.length || running} close={returnToPage} />
      </> : <ReadAll project={project} draft={manuscript} size={files.size} setSize={files.setSize}
        close={id => {
          if (id && !manuscript.dirty) manuscript.select(id)
          returnToPage()
        }} />}
    </aside>}
    {!!files.selected && <aside className="sideFiles" aria-label={t('本作创作成果', 'Story files')}>
      {fileHeading}
      <OutcomePanel files={files} backLabel={backLabel} onBack={returnToPage} onVersions={hasText ? versions : undefined}
        onDiscuss={text => {
          returnToPage()
          if (narrow && !split) setManual(false)
          showChat()
          insertIdea(text)
          requestAnimationFrame(() => discussion.current?.focus())
        }}
        onPlan={id => {
          returnToPage()
          if (narrow && !split) setManual(false)
          setRecords(false)
          showChat()
          setPlanId(id)
        }} />
    </aside>}
    {!narrow && (split || sheetOpen || viewing) && <ColumnDividers
      mode={!split ? 'sheet' : atBook ? 'book' : 'review'} folded={hidden || paperFolded} />}
  </div>
    {skills && <SkillsPage back={closeSkills} reason={
      busy || running ? t('请等当前任务结束', 'Wait for this task to finish') : undefined}
      use={item => {
        if (!(inspirations.batchTarget.current ?? inspirations.attach)([item])) return
        closeSkills()
        if (activeQuote || queueSlot?.querySelector('.passageQueue')) {
          showChat()
          return
        }
        returnToPage()
        setRecords(false)
        setPlanId('')
        if (narrow && !split) setManual(false)
        if (split) showChat()
        requestAnimationFrame(() => discussion.current?.focus())
      }} />}
  </>
}
