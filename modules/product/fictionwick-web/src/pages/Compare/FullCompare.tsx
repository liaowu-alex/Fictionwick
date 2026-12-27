import { StoryTerm } from '../../components/Manuscript/StoryTerm'
import { useLanguage } from '../../i18n'
import { Button, Select, Disclosure, Summary } from '../../boardui'
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { CandidateGrant } from '../../components/Grant/CandidateGrant'
import { readWorkspace } from '../../services/workspaces'
import { useWorkspace } from '../../stores/workspace'
import { archiveSync, flushAnnotations, refreshAnnotations } from '../../stores/archives'
import { ApiError } from '../../services/client'
import { savedBatches } from './archiveBatch'
import type { Archive } from '../../types/archives'
import type { Candidate, EvidenceRef, Project, Revision } from '../../types/workspace'
import { commissionedCandidate, revisionVersions } from '../../types/liveCommission'
import { count, lengthOf } from '../../utils/text'
import { RiArrowLeftLine, RiDownloadLine, RiGlassesLine } from '@remixicon/react'
import { download, export_work } from '../../utils/files'
import { FullTextField, WholeTitle } from '../../components/Chapters/ReadAll'
import { chapterName } from '../../components/Chapters/chapterName'
import { ProposalConversation, ProposalField, ProposalReview } from './ProposalPassages'
import { useProposalGroup, type ProposalDesk } from './useProposalGroup'
import { useCandidateDraft } from './useCandidateDraft'
import './fullReading.css'
import { explain } from '../../utils/requests'

function Change({ body, other, evidence, chapter, version }: {
  body: string; other: string; evidence?: EvidenceRef[]; chapter?: string; version?: string
}) {
  const { t } = useLanguage()
  if (body && evidence) {
    // One chapter per saved version. Use the offsets from the version which
    // actually changed this chapter, and only when the current text agrees.
    const spans = evidence.flatMap(({ span }) => span && span.revision_id === version &&
      span.chapter_id === chapter && span.start >= 0 && span.end <= body.length &&
      span.end > span.start && body.slice(span.start, span.end) === span.text ? [span] : [])
      .sort((a, b) => a.start - b.start)
    const parts: ReactNode[] = []
    let end = 0
    for (const span of spans) {
      if (span.start < end) continue
      parts.push(body.slice(end, span.start), <mark key={span.start}>{span.text}</mark>)
      end = span.end
    }
    return <p className="reading">{parts}{body.slice(end)}</p>
  }
  if (!body || !other || body === other) return <p className="reading">{body || t('本章为空', 'Empty chapter')}</p>
  // Compare code points so the highlight never splits a surrogate pair.
  const a = [...body], b = [...other]
  const size = Math.min(a.length, b.length)
  let start = 0, tail = 0
  while (start < size && a[start] === b[start]) start++
  while (start + tail < size && a.at(-tail - 1) === b.at(-tail - 1)) tail++
  const end = a.length - tail
  return <p className="reading">{a.slice(0, start).join('')}
    <mark>{a.slice(start, end).join('')}</mark>{a.slice(end).join('')}</p>
}

export function FullCompare({ desk, project, candidate, size, demo, blocked, back, close, report, reportId, submitted }: {
  desk: ProposalDesk; project: Project; candidate: Candidate; demo?: boolean; blocked: boolean; back?: () => void; close: () => void; report: (id: string) => void
  size: ComponentProps<typeof FullTextField>['size']; reportId?: string; submitted: () => void
}) {
  const { t } = useLanguage()
  const { save, busy, refresh, commission, data: { active_job_id } } = useWorkspace()
  const [branch, setBranch] = useState<Revision>()
  const [snapshot, setSnapshot] = useState<Revision>()
  const sheet = useRef<HTMLElement>(null)
  const [error, setError] = useState('')
  const [view, setView] = useState<'read' | 'compare'>('read')
  const [confirm, setConfirm] = useState<'reject' | 'accept'>()
  const [keep, setKeep] = useState<boolean>()
  const [syncing, setSyncing] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [previous, setPrevious] = useState<Archive<'annotations'>[]>()
  const [downloadError, notify] = useState('')
  const [retry, reload] = useState(0)
  const stale = project.revision.id !== candidate.base_id
  const task = commission?.task
  const live = commission && !demo && (!commission.info || commission.info.job_id === candidate.job_id ||
    task?.id === candidate.job_id)
  const delivered = live && commissionedCandidate(project, task)?.id === candidate.id
  const versions = live && task?.id === candidate.job_id ? revisionVersions(project, task) : undefined
  const revision = versions && task?.results.some(r => r.kind === 'candidate' &&
    r.id === candidate.id && r.revision_id === candidate.revision_id) ? versions : undefined
  const verifyVersion = !!revision
  const revisedNumber = (revision?.revised.findIndex(c => c.id === candidate.id) ?? -1) + 1
  const label = !revision ? '' : candidate.id === revision.origin.id ? t('初稿', 'First draft')
    : candidate.id === revision.trial?.id ? t('试改稿', 'Trial edit')
    : revisedNumber ? t('修订稿', 'Revision') + ' v' + revisedNumber
    : t('起草稿', 'Draft') + ' v' + (project.candidates.filter(c => c.job_id === candidate.job_id)
      .findIndex(c => c.id === candidate.id) + 1)
  const unapproved = !!revision && candidate.status === 'needs_revision'
  const saved = unapproved && branch && branch.chapters.some(c => c.body.trim()) &&
    branch.chapters.every((c, index) => c.id === task?.chapter_ids[index])
  const deliveredLength = branch ? lengthOf(branch.chapters) : 0
  const ordered = branch && task && branch.chapters.length === task.chapter_ids.length &&
    branch.chapters.every((c, i) => c.id === task.chapter_ids[i] &&
      (i < task.done.length ? !!c.body.trim() && c.id === task.done[i] : !c.body.trim()))
  // SQLite also keeps the delivered job active. Only synced workspaces exclude it after delivery.
  const inProgress = archiveSync && candidate.job_id === active_job_id
  const ready = candidate.status === 'ready' && !inProgress && (!live || delivered && !!ordered && !!task?.done.length &&
    (!revision || deliveredLength >= 9000 && deliveredLength <= 11000))
  const hold = project.holds?.find(h => h.target_id === candidate.id && h.reason === 'recheck')
  const parent = project.candidates.find(c => c.id === candidate.parent_candidate_id)
  const reviews = project.reports.filter(r => project.candidates.some(c =>
    c.job_id === candidate.job_id && r.revision_id === c.revision_id))
  const review = reviews.findLast(r => r.revision_id === candidate.revision_id && (!reportId || r.id === reportId) &&
    (!delivered || r.status === 'complete'))
  const draft = useCandidateDraft(project.id, candidate, branch)
  const editable = ready && !hold && !stale && !project.readonly
  const notes = useProposalGroup(project, candidate, draft, desk, busy || syncing || conflict || !editable, () => setView('read'))
  const reviewed = () => savedBatches(project.id, candidate.id, candidate.revision_id)
  const unsent = archiveSync && (notes.value.rows.some(row => !row.replies) ||
    reviewed().some(row => row.value.items.some(item => item.sent === false)))
  const modified = draft.changed.length > 0
  const [selectedReference, setReference] = useState('')
  const reference = selectedReference || (revision && revision.origin.id !== candidate.id
    ? revision.origin.revision_id : candidate.base_id)
  const comparingEdits = modified && reference === candidate.revision_id
  // Reading and comparing the author's copy to the delivered draft never
  // require a second request. Only fetch another review snapshot on demand.
  const base = comparingEdits || view === 'read' ? branch :
    reference === project.revision.id ? project.revision : snapshot?.id === reference ? snapshot : undefined
  const readyToRead = !!branch && !!base && draft.loaded && (!ready || notes.loaded) && !error
  const alternatives = reviews.filter((r, i) => r.revision_id !== candidate.revision_id &&
    i === reviews.findLastIndex(other => other.revision_id === r.revision_id))
  const selected = alternatives.find(r => r.revision_id === reference)
  const showEvidence = view === 'compare' && revisedNumber > 0 && !modified &&
    reference === revision?.origin.revision_id
  const baseline = comparingEdits ? t('总监交稿', 'Delivered draft') : reference === parent?.revision_id ? t('原候选', 'Original candidate') :
    selected ? selected.round ? t(`第 ${selected.round} 轮修订稿`, `Revision ${selected.round}`) : t('首评稿', 'First review') : t('原稿', 'Original')
  const decision = ready && !hold && reviews.findLast(r => r.comparison && r.status === 'complete' &&
    (!revision || r.revision_id === candidate.revision_id))
  const missing = !branch ? candidate.revision_id : !base ? reference : undefined
  useEffect(() => {
    if (!missing) return
    let active = true
    void readWorkspace(project.id, missing).then(({ project }) => {
      if (!active) return
      if (missing === candidate.revision_id) {
        if (verifyVersion && !project?.candidates.some(c => c.job_id === candidate.job_id &&
            c.id === candidate.id && c.revision_id === missing)) throw new Error('候选与所选版本不符，请重查原任务。')
        setBranch(project!.revision)
      }
      else setSnapshot(project!.revision)
    }).catch(err => { if (active) setError(explain(err)) })
    return () => { active = false }
  }, [project.id, missing, candidate.id, candidate.job_id, candidate.revision_id, retry, verifyVersion])

  async function reread() {
    setSyncing(true)
    const local = reviewed()
    try {
      await refreshAnnotations(project.id)
      await refresh()
      notes.reread()
      notes.say('')
      setPrevious(local)
      setConflict(false)
      setKeep(undefined)
      draft.setFailed(false)
    } catch (err) {
      notes.say(explain(err))
    } finally { setSyncing(false) }
  }
  async function choose(kind: 'accept' | 'reject') {
    if (!readyToRead || busy || syncing || conflict || !ready || notes.working || (editable && notes.reviewing)) return
    setSyncing(true)
    try {
      if (archiveSync && !await flushAnnotations(project.id, candidate.id)) {
        notes.say(t('请先处理未同步的批注。', 'Resolve unsynced notes first.'))
        return
      }
      const versions = reviewed()
      const pending = versions.some(row => row.value.items.some(item => item.sent === false))
      if (pending && keep === undefined) return setConfirm(kind)
      const check = archiveSync ? {
        annotation_versions: Object.fromEntries(versions.map(row => [row.id, row.version])),
        keep_unsent: pending ? keep : undefined,
      } : {}
      const change = kind === 'accept' && modified
        ? { kind, candidate_id: candidate.id, ...check, candidate_revision_id: candidate.revision_id,
            edits: draft.changed.map(({ id, title, body }) => ({ chapter_id: id, title, body })) }
        : { kind, candidate_id: candidate.id, ...check }
      const ok = await save(change, undefined, archiveSync ? err => {
        if (err instanceof ApiError && err.code === 'CONFLICT') setConflict(true)
        notes.say(explain(err))
      } : undefined)
      if (ok) { notes.complete(kind); draft.clear(); close() }
      else if (kind === 'accept') draft.setFailed(true)
    } finally { setSyncing(false) }
  }
  function compareWith(id: string) {
    if (id === reference) return
    setError('')
    setReference(id)
  }
  const status = unapproved ? t('未通过', 'Not approved') :
    candidate.status === 'accepted' ? t('已采纳', 'Accepted') : candidate.status === 'rejected'
    ? t('已退回', 'Returned') : stale ? t('底稿已变化', 'Base changed') : hold ? t('暂停采纳', 'On hold') :
      ready ? t('待采纳', 'Pending') : t('尚未交付', 'Not delivered')
  const deviation = deliveredLength < 9000 ? t('篇幅偏短', 'Below target') :
    deliveredLength > 11000 ? t('篇幅偏长', 'Above target') : t('篇幅达标', 'Within target')
  const stats = <span className="proposalInfo">
    <span>{draft.chapters.length} {t('章', 'chapters')}{!live && <> · {lengthOf(draft.chapters)} {t('字', 'chars')}</>}</span>
    {live && <span>{deliveredLength} {t('字', 'chars')}　{ready || revision ? deviation : t('真实委托', 'Live')}</span>}
    {revision && <span className="revisionVersion">{label}</span>}
    {demo && <span className="demoSource" title={t('离线样稿 · 模拟评阅', 'Offline sample · Simulated review')}>{t('离线样稿', 'Offline sample')}</span>}
  </span>
  const reviewLabel = modified ? t('查看交稿评阅', 'Original reviews') : t('查看试读与审稿', 'Reader reviews')
  const downloadLabel = unapproved ? t('下载未通过稿', 'Download unapproved draft') : t('下载候选稿', 'Download draft')
  const versionName = label + ' · ' + status
  return <>
    {editable && !!branch && notes.loaded && <ProposalConversation notes={notes} desk={desk} />}
    <div className="fullOptions">
      {back && <Button className="icon" aria-label={t('返回工作区', 'Back to studio')}
        title={t('返回正文', 'Back to draft')} onClick={back}><RiArrowLeftLine /></Button>}
      <div role="group" aria-label={t('候选稿查看方式', 'Draft view')} className="fullMode">
        <Button aria-pressed={view === 'read'} onClick={() => { setError(''); setView('read') }}>{t('读全文', 'Read all')}</Button>
        <Button aria-pressed={view === 'compare'} onClick={() => {
          if (view === 'read' && modified) compareWith(candidate.revision_id)
          else if (!modified && reference === candidate.revision_id) compareWith(candidate.base_id)
          setView('compare')
        }}>{t('看对照', 'Compare')}</Button>
      </div>
      <small className="proposalStatus">{label || (parent ? t('候选副本', 'Copy') : t('候选稿', 'Proposal'))} · {status}</small>
      <div className="proposalActions">
        {review && <Button className="reviewLink" title={reviewLabel} aria-label={reviewLabel} onClick={() => report(review.id)}>
          <RiGlassesLine /><span>{reviewLabel}</span></Button>}
        {branch && branch.chapters.length > 1 && <Select className="chapterJump" value="" aria-label={t('定位候选章节', 'Select draft chapter')}
          onChange={e => {
            const target = sheet.current?.querySelectorAll<HTMLElement>('.candidateChapter')[Number(e.target.value)]
            target?.scrollIntoView({ block: 'start' })
            target?.focus({ preventScroll: true })
          }}>
          <option disabled value="">{t('跳到章节', 'Jump to chapter')}</option>
          {draft.chapters.map((c, i) => <option key={c.id} value={i}>{t(`第 ${i + 1} 章`, `Chapter ${i + 1}`)}　{chapterName(c.title, c.body)}</option>)}
        </Select>}
        {readyToRead && (editable || saved) && <Button className="icon" disabled={!live && draft.empty >= 0} aria-label={downloadLabel} title={downloadLabel} onClick={async () => {
          notify('')
          try {
            if (revision) await download(t('【' + versionName + '】', '[' + versionName + '] ') + project.title, export_work(branch))
            else if (live) await download(project.title + t('（待采纳）', ' (pending adoption)'), export_work(branch))
            else await download(project.title + t('（候选稿）', ' (candidate)'), export_work({ ...branch, chapters: draft.chapters }))
          }
          catch (e) { notify(explain(e)) }
        }}><RiDownloadLine /></Button>}
      </div>
    </div>
    <section className="scroll manuscript comparison fullReading" data-view={view} ref={sheet}
      onKeyDown={event => {
        if (editable && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          if (modified) draft.retry()
        }
      }}>
      {error ? <p role="alert">{error}<Button onClick={() => { setError(''); reload(n => n + 1) }}>{t('重读候选', 'Reload draft')}</Button></p>
        : !readyToRead || !base ? <p className="loading" role="status">{t('正在载入对照版本…', 'Loading comparison…')}</p> : <article className="page stack">
          {view === 'compare' && <div className="proposalSummary">
            <span>{baseline} · {lengthOf(base.chapters)} {t('字', 'chars')}</span>{stats}
          </div>}
          {downloadError && <p role="alert">{downloadError}</p>}
          {delivered && !ready && <p className="warning">{t('章节与任务记录不符，请重查原任务。', 'Chapter list differs from the receipt. Check the original task.')}</p>}
          {live && ready && modified && <p className="note">
            {t(`手改后 ${lengthOf(draft.chapters)} 字。右上角下载保留交稿原文。`, `Edited length ${lengthOf(draft.chapters)} characters. The top download keeps the original draft.`)}
            <Button className="accent" disabled={draft.empty >= 0} onClick={async () => {
              notify('')
              try { await download(project.title + t('（手改待采纳）', ' (edited, pending adoption)'), export_work({ ...branch, chapters: draft.chapters })) }
              catch (e) { notify(explain(e)) }
            }}>{t('另存手改稿', 'Save edited draft')}</Button>
          </p>}
          {view === 'compare' && !modified && decision && <p className="note">{t('交回', 'Delivered · ')}{review?.round ? t(`第 ${review.round} 轮已核稿`, `Reviewed draft ${review.round}`) : t('首评已核稿', 'Reviewed first draft')}{t('。第', '. Round')} {decision.round} {t('轮复读', ' reread')}　{decision.comparison?.reason}</p>}
          {review?.status === 'partial' && <p className="warning">{t('评阅未完成，本版尚未验证。', 'Review incomplete. This version is unverified.')}</p>}
          {review?.status === 'stale' && <p className="warning">{t('这份评阅已过期，仅供对照。', 'This review is outdated and for comparison only.')}</p>}
          {view === 'compare' && (modified || !!alternatives.length || parent) && <label>{t('对照版本', 'Compare with')}　<Select value={reference} onChange={event => compareWith(event.target.value)}>
            {modified && <option value={candidate.revision_id}>{t('总监交稿', 'Delivered draft')}</option>}
            <option value={candidate.base_id}>{t('原稿', 'Original')}</option>
            {parent && <option value={parent.revision_id}>{t('原候选', 'Original candidate')}</option>}
            {alternatives.map(r => <option key={r.id} value={r.revision_id}>
              {r.round ? t(`第 ${r.round} 轮修订稿`, `Revision ${r.round}`) : t('首评稿', 'First review')}{r.status === 'partial' ? t('　未验证', ' · Unverified') : ''}
            </option>)}
          </Select></label>}
          {view === 'compare' && modified && <p className="small muted">
            {t('试读和审稿仅针对总监交稿。', 'Reviews cover the delivered draft only.')}
          </p>}
          {showEvidence && <p className="small muted">{t('初稿标出首评提到的原文，修订稿标出本轮改过的段落。',
            'Highlights show the passages cited in the first review and the revised paragraphs.')}</p>}
          {ready && stale && <p className="note">{t('底稿已变，这份候选仅供对照。请根据现稿重新委托。', 'The base changed. This draft is for comparison only. Request a new version from the current text.')}</p>}
          {previous && <section className="reviewChanges" aria-live="polite">
            <strong>{t('批注更新 · 请核对两端内容', 'Review notes on both devices')}</strong>
            <div className="reviewColumns">
              {[previous, reviewed()].map((entries, i) => <div key={i}>
                <h3>{i ? t('最新批注', 'Latest notes') : t('原先核对的批注', 'Previously reviewed')}</h3>
                {entries.map(({id, version, value}) => <div key={id}>
                  <small>{t('版本 ', 'Version ')}{version} · {value.common_instruction}</small>
                  {value.items.map(item => <p key={item.id}>{item.order} · {item.span.text}　{item.instruction}
                    {item.sent === false && t('（未发送）', ' (unsent)')}</p>)}
                </div>)}
              </div>)}
            </div>
            <Button onClick={() => setPrevious(undefined)}>{t('已核对', 'Reviewed')}</Button>
          </section>}
          {blocked && <p className="note">{t('还有未保存的修改，请先核对现稿。', 'Check your unsaved edits first.')}</p>}
          {ready && !stale && hold && <CandidateGrant project={project} candidate={candidate}
            branch={branch} hold={hold} blocked={blocked} submitted={submitted} />}
          {draft.chapters.map((chapter, i) => {
            const original = base.chapters.find(c => c.id === chapter.id)
            const before = original?.body ?? ''
            const after = chapter.body
            const changed = showEvidence && i < revisedNumber ? revision?.revised[i] : undefined
            const facts = branch.memories.filter(m => m.from_chapter_id === chapter.id && m.status !== 'active')
            return <section className="line candidateChapter" key={chapter.id} tabIndex={-1}>
              {view === 'read' && editable ? <>
                <div className="proposalChapterTitle">
                  <span>{t(`第 ${i + 1} 章`, `Chapter ${i + 1}`)}</span>
                  <WholeTitle item={chapter} number={i + 1} readOnly={busy || notes.working} change={draft.change}
                    savedBody={branch.chapters[i].body} />
                  {i === 0 && stats}
                </div>
                <ProposalField item={chapter} number={i + 1} size={size} notes={notes} />
              </> : <>
                {i === 0 && view === 'read' && stats}
                <h2 className="chapterTitle">{t(`第 ${i + 1} 章`, `Chapter ${i + 1}`)}　{chapterName(chapter.title, chapter.body)}</h2>
                <div className="compareText">
                  {view === 'compare' && <div>
                    <h3>{original?.title && original.title !== chapter.title ? original.title + ' · ' : ''}{baseline}　{count(before)} {t('字', 'chars')}</h3>
                    {original ? <Change body={before} other={after} chapter={chapter.id} version={reference}
                      evidence={showEvidence ? selected?.issues.flatMap(issue => issue.evidence) : undefined} /> :
                      <p className="muted">{t('原稿无此章', 'New chapter')}</p>}
                  </div>}
                  <div>
                    {view === 'compare' && <h3>{modified ? t('我的修改', 'My edits') : t('候选稿', 'Candidate')}　{count(after)} {t('字', 'chars')}　{!original ? t('新增', 'Added') : before === after && original.title !== chapter.title ? t('仅改章名', 'Title changed') : before === after ? t('正文未改', 'Unchanged') : before ? t('有改动', 'Changed') : t('起草', 'Draft')}</h3>}
                    <Change body={after} other={view === 'compare' ? before : ''}
                      chapter={chapter.id} version={changed?.revision_id} evidence={changed?.changes} />
                  </div>
                </div>
              </>}
              {!!facts.length && <Disclosure>
                <Summary>{modified && t('总监交稿 · ', 'Delivered draft · ')}{t(`候选依据（${facts.length}）`, `Draft sources (${facts.length})`)}</Summary>
                {facts.map(m => <div key={m.id}>
                  <StoryTerm kind={m.kind} />　{m.holder} {m.claim}　{m.status === 'candidate' ? t('仅本候选', 'This draft only') : t('待复核', 'Review needed')}
                  {m.evidence.map((r, j) => <blockquote key={j}>{r.span?.text}</blockquote>)}
                </div>)}
              </Disclosure>}
            </section>
          })}
        </article>}
    </section>
    <footer className="fullFooter muted">
      {editable && notes.reviewing ? <ProposalReview notes={notes} /> : ready && <>
        {conflict ? <>
          <small role="alert">{t('批注或底稿已更新，本端修改已保留。', 'Notes or manuscript changed. Your edits are kept.')}</small>
          <Button disabled={syncing} onClick={() => void reread()}>{t('重读对照', 'Compare updates')}</Button>
        </> : confirm ? <>
          {unsent ? <div className="unsentChoice" role="group" aria-label={t('未发意见', 'Unsent notes')}>
            <Button aria-pressed={keep === true} onClick={() => setKeep(true)}>{t('保留未发意见', 'Keep unsent')}</Button>
            <Button aria-pressed={keep === false} onClick={() => setKeep(false)}>{t('舍弃未发意见', 'Discard unsent')}</Button>
          </div> :
          <small role="status">{confirm === 'reject' ? t('退回会清除本次正文修改，原稿与批注记录保留。', 'Return this draft and discard edits? The original and local notes will stay.') :
            t('还有未发送的标记。采纳当前稿后，意见只留在本机记录里。', 'Unsent notes will stay in your local history without being sent.')}</small>}
          <div className="row">
            <Button onClick={() => { setConfirm(undefined); setKeep(undefined) }}>{t('取消', 'Cancel')}</Button>
            <Button disabled={busy || syncing || notes.working || (unsent && keep === undefined) || confirm === 'accept' && (!editable || blocked || draft.empty >= 0)}
              onClick={() => { setConfirm(undefined); void choose(confirm); setKeep(undefined) }}>
              {confirm === 'reject' ? t('确认退回', 'Return draft') : t('采纳当前稿', 'Accept as is')}
            </Button>
          </div>
        </> : <>
          <small role="status">
            {hold ? t('待复核，原稿保留。', 'Needs review. The original stays.') :
              stale ? t('当前稿已变，仅供对照。', 'The draft changed. Compare only.') :
              !readyToRead ? '' :
              notes.working ? t('总监正在看选段…', 'Reviewing selections…') :
              draft.failed ? t('未能确认采纳，修改已保留。', 'Not confirmed. Your edits are kept.') :
              notes.message || (draft.empty >= 0 ? t(`请补全第 ${draft.empty + 1} 章正文`, `Complete chapter ${draft.empty + 1}`) :
              draft.unavailable ? t('本机暂存受限，离开前请下载。', 'Storage unavailable. Download before leaving.') :
              draft.pending ? t('正在暂存…', 'Saving locally…') :
              modified && draft.tabOnly ? t('本机存储受限，请备份修改', 'Local storage limited. Back up your edits.') :
              modified ? t(`已暂存 ${draft.changed.length} 章修改 · 原稿保留`, 'Edits saved locally · Original kept') :
              t('可直接编辑，原稿保留', 'Edit in place · Original kept'))}
          </small>
          <div className="row">
            {editable && notes.value.rows.length > 0 && <Button className="pendingProposal" disabled={notes.working}
              onClick={() => { setView('read'); notes.open(true); desk.showChat() }}>{t('选段 ', 'Marks ')}{notes.value.rows.length}</Button>}
            <Button className="rejectProposal" disabled={!readyToRead || busy || syncing || notes.working || !!previous} onClick={() => modified || unsent || notes.value.rows.length ? setConfirm('reject') : choose('reject')}
              aria-label={t('拒绝并保留原稿', 'Reject and keep original')}>{t('退回', 'Return')}</Button>
            <Button className="primary" disabled={!readyToRead || busy || syncing || !!previous || !editable || blocked || notes.working || draft.empty >= 0}
              onClick={() => unsent || notes.value.rows.length ? setConfirm('accept') : choose('accept')}>{t('整篇采纳', 'Accept all')}</Button>
          </div>
        </>}
      </>}
      {unapproved ? <>
        <small>{t('本版只读。另存仅复制章名和正文，不继承委托授权。', 'Read only. Save a copy with titles and text only, without billing permission.')}</small>
        {saved && branch && <Button className="secondary revisionCopy" disabled={!readyToRead || busy || syncing || blocked}
          onClick={() => void save({
            kind: 'create', title: project.title + t('（' + label + '副本）', ' (' + label + ' copy)'), idea: '',
            chapters: branch.chapters.filter(c => c.title.trim() && c.body.trim()).map(({ title, body }) => ({ title, body })),
          })}>{t('另存编辑', 'Save a copy')}</Button>}
      </> : candidate.status === 'needs_revision' && <small>{t('原稿未变。请在任务记录中核对进度和授权。', 'Original unchanged. Check progress and permissions in task history.')}</small>}
    </footer>
  </>
}
