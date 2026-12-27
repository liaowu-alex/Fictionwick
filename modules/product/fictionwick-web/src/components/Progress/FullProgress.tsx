import { useLanguage } from '../../i18n'
import { ProgressBar, Button, Input, Disclosure, Summary } from '../../boardui'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { readResumeCost, readRevisionLedger } from '../../services/jobs'
import { readWorkspace } from '../../services/workspaces'
import { readSession } from '../../services/sessions'
import { activeAccess } from '../../stores/access'
import { explain, notes } from '../../utils/requests'
import { count, lengthOf, revisionTargets } from '../../utils/text'
import type { Approval, FillRequest, Job, RevisionApproval, Trace } from '../../types/jobs'
import type { Candidate, Project, Revision } from '../../types/workspace'
import { FullConfirmation } from '../Grant/FullGrant'
import { CommissionConsent, useCommissionWatch } from '../Grant/CommissionConsent'
import { useWorkspace } from '../../stores/workspace'
import { cny, commissionedCandidate, hasCommissionBudget, hasRevision, remainingCommission,
  revisionApproval, revisionVersions } from '../../types/liveCommission'

interface ProgressProps {
  recheck: () => void
  events: Trace[]
  job: Job; project: Project; candidate?: Candidate; show?: (id: string) => void
  showReport?: (id: string) => void; reportAction?: ReactNode
  resume?: (methods: boolean, live?: FillRequest['live'], revision?: RevisionApproval, approval?: Approval) => void
}

export function FullProgress(props: ProgressProps) {
  const { job, project, recheck } = props
  const { t } = useLanguage()
  if (!hasRevision(job)) return <DraftProgress {...props} />
  const versions = revisionVersions(project, job)
  if (!versions) return <p className="warning">
    {t('初稿与原任务尚未核对，请重查。', 'Check the original draft and task.')}
    <Button className="accent" onClick={recheck}>{t('重查原任务', 'Reload task')}</Button>
  </p>
  return <RevisionProgress {...props} versions={versions} key={versions.origin.id + ':' + versions.latest.id} />
}

function DraftProgress({ job, project, candidate, show, showReport, reportAction, resume, recheck }: ProgressProps) {
  const { t } = useLanguage()
  const [approvedFor, approve] = useState('')
  const [authorization, setAuthorization] = useState('')
  const [cost, setCost] = useState<Awaited<ReturnType<typeof readResumeCost>>>()
  const [checking, setChecking] = useState(false)
  const [costError, setCostError] = useState(false)
  const { commission, data: { version }, refresh } = useWorkspace()
  const terms = commission?.info
  const live = commission && job.mode === 'live'
  const bound = live && terms?.state === 'bound' && terms.project_id === project.id && terms.job_id === job.id
  const unverified = job.totals.unknown > 0 || Number(job.totals.reserved) > 0
  const renewable = !live || bound && !terms.reason && !unverified && hasCommissionBudget(terms, job)
  const consentKey = JSON.stringify([version, terms, job.id, job.mode, job.status, job.step_count,
    job.chapter_ids, job.done, job.remaining, job.stage, job.round,
    job.call_count, job.totals, job.pending_approval, project.id, project.idea, project.revision.id,
    candidate?.id, candidate?.base_id, candidate?.revision_id, job.reason])
  const authorize = authorization === consentKey
  const reload = commission?.reload
  const pause = live && job.correction_used && job.status === 'paused'
    ? JSON.stringify([job.id, job.step_count, job.call_count]) : ''
  const [settled, setSettled] = useState('')
  useEffect(() => {
    if (!pause || !reload) return
    // A quick rejection can reach API-010 before the new workspace version.
    // Wait for both reads so a new review never captures the previous receipt.
    let active = true
    void Promise.all([reload(), refresh()]).then(() => {
      if (active) setSettled(pause)
    })
    return () => { active = false }
  }, [pause, reload, refresh])
  useCommissionWatch(!!resume && authorize)
  const pending = job.status === 'waiting' ? job.pending_approval : null
  const local = pending?.operation === 'extend_local_edit'
  const methods = notes(project.id).get('methods.' + job.id) === 'true'
  const versions = project.candidates.filter(c => c.job_id === job.id)
  const best = versions.find(c => c.id === job.best_id)
  const reports = project.reports.filter(r => job.results.some(item =>
    item.kind === 'review' && item.id === r.id && item.revision_id === r.revision_id))
  const report = reports.at(-1)
  const snapshots = versions.filter(c => c.id !== candidate?.id && c.id !== best?.id)
  const waiting = !!job.round && !['ready', 'completed', 'cancelled'].includes(job.status)
  const separate = best && candidate && best.id !== candidate.id
  const hasNew = waiting && candidate && candidate.revision_id !== report?.revision_id && !local
  const approved = approvedFor === consentKey
  const matches = pending && pending.job_id === job.id && pending.scope === job.scope &&
    candidate?.id === pending.candidate_id && candidate.job_id === job.id && candidate.scope === job.scope &&
    (!live || !project.readonly && candidate.base_id === project.revision.id &&
      job.results.some(row => row.kind === 'candidate' && row.id === candidate.id && row.revision_id === candidate.revision_id))
  const permission: Approval | undefined = matches && approved ? {
    pending_id: pending.pending_id, candidate_id: pending.candidate_id, operation: pending.operation,
    target_id: pending.target_id, continue_run: true,
  } : undefined
  const canResume = !pending || !!permission
  async function reviewCost() {
    if (!bound || !job.correction_used) {
      setAuthorization(consentKey)
      return
    }
    setChecking(true)
    setCostError(false)
    try {
      const [info, summary] = await Promise.all([commission.reload(),
        readResumeCost(job, AbortSignal.timeout(15000))])
      if (!info || info.reason || JSON.stringify(info) !== JSON.stringify(terms)) {
        recheck()
        return
      }
      setCost(summary)
      setAuthorization(consentKey)
    } catch {
      setCostError(true)
      recheck()
    } finally {
      setChecking(false)
    }
  }
  return <section className="fillProgress" data-finished={['ready', 'completed', 'cancelled'].includes(job.status) || undefined}>
    <p>{job.chapter_ids.length ? t('整稿已写 ', 'Drafted ') + job.done.length + ' / ' + job.chapter_ids.length + t(' 章', ' chapters') : t('规划全篇', 'Planning story')}　{job.length} {t('字', 'chars')}</p>
    {!!job.chapter_ids.length && <ProgressBar size="sm" value={job.done.length} maxValue={job.chapter_ids.length} aria-label={t('整稿起草进度', 'Drafting progress')} />}
    <p className="small muted">{t('目标', 'Goal')} {project.goal} {t('字　常规起草纠错', 'chars · Standard draft correction')} {job.correction_used ? t('已用一次', 'Used once') : t('尚未使用', 'Unused')}</p>
    <p className="row"><span>{t(`修订 ${job.round} 轮`, `Revision round ${job.round}`)}</span>{job.round > 0 && <span>{t('整篇最多两轮', 'Two rounds maximum')}</span>}</p>
    {report && <p>{report.round ? t(`第 ${report.round} 轮复读`, `Reread ${report.round}`) : t('首评', 'Initial review')}　{t('已收反馈', 'Received')} {report.responses.length} {t('条　审稿', 'reactions · Review ')}{report.status === 'complete' ? t('完成', 'complete') : report.status === 'stale' ? t('已过期', 'Outdated') : t('待完成', 'pending')}</p>}
    {waiting && (hasNew || report?.status === 'partial') && <p className="warning">
      {t('新稿未验证，复读与复核尚未完成。', 'Unverified draft. Reread and review are pending.')}{best ? t('上次已核稿已保留。', 'Previous reviewed draft retained.') : t('暂无合格的已核稿。', 'No eligible reviewed drafts yet.')}
    </p>}
    {job.edit_budgets.map(b => <p key={b.chapter_id} className="small muted">
      {project.revision.chapters.find(c => c.id === b.chapter_id)?.title}　{t('原章', 'Original chapter')} {b.original_length} {t('字，已授权累计改动', 'chars, approved changes')} {Math.round(b.ratio * b.original_length)} {t('字', 'chars')}
    </p>)}
    {pending && <>
      <p className="note">{pending.impact}</p>
      {live && <p className="small">{matches
        ? t('当前版本 ' + version + '。请重新核对这处改动、发送范围和费用，也可以结束任务并保留记录。',
          'Current version ' + version + '. Review this change, scope and charges again, or end the task and keep the history.')
        : t('候选或底稿有变化，请核对原任务。', 'The proposal or original has changed. Check the original task.')}</p>}
    </>}
    {(candidate && show || reportAction) && <div className="row draftActions">
      {candidate && show && <Button className="accent" onClick={() => show(candidate.id)}>
        {local ? t('查看旧章对比', 'Compare original') : waiting && (hasNew || report?.status === 'partial') ? t('查看待核候选', 'Review pending draft') : t('查看整篇候选', 'View full draft')}
      </Button>}
      {show && separate && <Button className="accent" onClick={() => show(best.id)}>{t('查看上次已核稿', 'View previous reviewed draft')}</Button>}
      {reportAction}
    </div>}
    {job.round > 0 && <Disclosure>
      <Summary>{t('试读、复读与取舍', 'Readings and recommendations')}</Summary>
      {reports.map(r => {
        const version = versions.find(c => c.revision_id === r.revision_id)
        return <div className="line" key={r.id}>
          <strong>{r.round ? t(`第 ${r.round} 轮复读`, `Reread ${r.round}`) : t('首评', 'Initial review')}　{r.status === 'partial' ? t('未完成', 'Incomplete') : r.status === 'stale' ? t('已过期', 'Outdated') :
            version?.id === best?.id ? t('已核较好稿', 'Preferred draft') : t('已评阅', 'Reviewed')}</strong>
          <p className="small">{r.comparison?.reason || r.judgment}</p>
          {show && version && <Button className="accent" onClick={() => show(version.id)}>{t('查看本版', 'View draft')}</Button>}
          {showReport && <Button className="accent" onClick={() => showReport(r.id)}>{t('查看报告', 'View report')}</Button>}
        </div>
      })}
    </Disclosure>}
    {show && !!snapshots.length && <Disclosure>
      <Summary>{t('追溯起草和纠错', 'Drafting and corrections')}{job.round > 0 ? t('、修订', ', revisions') : ''}{t(`（${snapshots.length}）`, ` (${snapshots.length})`)}</Summary>
      {snapshots.map((snapshot, i) => <p key={snapshot.id} className="small">
        <Button className="accent" onClick={() => show(snapshot.id)}>{t(`第 ${i + 1} 份`, `Draft ${i + 1}`)}</Button>
        {job.results.find(result => result.id === snapshot.id)?.summary}
      </p>)}
    </Disclosure>}
    {job.status === 'running' && <p className="small muted">{t('整稿待你确认后才会写入。关页后继续运行。', 'The full draft needs your approval. Work continues if you close this tab.')}</p>}
    {resume && live && !renewable && <p className="warning" role="status">
      {unverified ? t('费用待核，暂停补做。', 'Charges pending. Further attempts are paused.') :
        commission.error || terms?.reason || (bound ? t('额度不足，不能继续。', 'Insufficient budget to resume.') :
          t('请先核对原任务授权。', 'Verify the original authorization.'))}
      <Button className="accent" onClick={() => { void commission.reload(); recheck() }}>{t('重查原任务', 'Check original task')}</Button>
    </p>}
    {resume && renewable && <>
      {pending && <label className="fillChoice">
        <Input type="checkbox" checked={approved} disabled={!matches} onChange={e => { approve(e.target.checked ? consentKey : ''); setAuthorization('') }} />
        {local ? t('仅同意本次旧章改动', 'Approve these chapter changes only') : t('仅同意本次增章', 'Approve this new chapter only')}
      </label>}
      {costError && <p role="alert">{t('进度与账目尚未核清，请重查后再确认。', 'Check the latest progress and charges before confirming.')}</p>}
      {authorize && bound
        ? <CommissionConsent key={consentKey} amendment={!!pending}
          review={cost && <>
            {t('本次委托已计', 'Charged so far')} ¥{cost.effective}
            {!!cost.chapter && cost.latest?.stage === 'draft' &&
              (cost.latest.error_code
                ? t(`。第 ${cost.chapter} 章起草未取得有效结果，本次只补做原起草步骤一次。`,
                  `. Chapter ${cost.chapter} has no usable draft. Retry that drafting step once.`)
                : t(`。第 ${cost.chapter} 章初稿有冲突。本次只确认本章纠错一次，解决冲突后按原委托继续计费。`,
                  `. Chapter ${cost.chapter} has a conflict. Approve one correction for this chapter. If resolved, the original commission continues with per-step charges.`))}
            {!!cost.chapter && cost.latest?.stage === 'correct' && cost.latest.error_code === 'INVALID_OUTPUT' &&
              t(`。第 ${cost.chapter} 章上次纠错已计 ¥${cost.latest.actual ?? cost.latest.estimate}，未取得有效结果。本次只补做该步一次。`,
                `. The last correction for chapter ${cost.chapter} cost ¥${cost.latest.actual ?? cost.latest.estimate} and returned no usable result. This approval repeats that step once.`)}
          </>}
          terms={terms} input={project.idea} resume disabled={!canResume} submit={(methods, live) => {
            setAuthorization('')
            if (canResume) resume(methods, live, undefined, permission)
          }} />
        : authorize && job.mode === 'live'
        ? <FullConfirmation resume live methods={methods} disabled={!canResume} submit={(use, grant) => resume(use, grant, undefined, permission)} />
        : <Button className="primary" disabled={!canResume || checking || !!pause && settled !== pause}
          onClick={() => job.mode === 'live' ? void reviewCost() : resume(methods, undefined, undefined, permission)}>
          {checking ? t('正在核对费用…', 'Checking charges…') : job.mode === 'live' ? t('核对费用后继续', 'Check cost and continue') : t('继续演示', 'Resume demo')}
        </Button>}
    </>}
  </section>
}

type Versions = NonNullable<ReturnType<typeof revisionVersions>>
type RevisionProps = ProgressProps & { versions: Versions }
type RevisionLedger = Awaited<ReturnType<typeof readRevisionLedger>>

function RevisionCosts({ ledger, events }: { ledger: RevisionLedger; events: Trace[] }) {
  const { t } = useLanguage()
  const reasons = new Map<string, number>()
  const failures = new Map(events.filter(event => event.type === 'tool_result' && event.data.stage === 'failed')
    .map(({ data }) => [data.call_id, data.warning_field]))
  for (const id of ledger.added.invalidIds) {
    const reason = failures.get(id) || t('待核分类', 'Classification pending')
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
  }
  return <Disclosure>
    <Summary>{t('原账与本轮费用', 'Original and additional charges')}</Summary>
    {[ledger.original, ledger.added].map((row, index) => <p className="small" key={index}>
      <strong>{index ? t('本轮新增', 'New') : t('原委托', 'Original')}</strong>　{row.rate
        ? t('无效输出 ' + row.refused + '/' + row.sent + '（' + row.rate + '）', 'Invalid ' + row.refused + '/' + row.sent + ' (' + row.rate + ')')
        : t('未实跑', 'No calls sent')} · {t('未发 ', 'Unsent ')}{row.unsent} · {t('估价 ', 'Estimate ')}¥{row.estimate}
      {row.actual !== null && <> · {t('实扣 ', 'Actual ')}¥{row.actual}</>}
    </p>)}
    {!!reasons.size && <p className="small">{t('新增拒收', 'New rejections')}　{Array.from(reasons,
      ([reason, n]) => reason + ' × ' + n).join(' · ')}</p>}
    <p className="small">{t('预留 ', 'Reserved ')}¥{ledger.summary.reserved} · {t('待核 ', 'Pending ')}{ledger.summary.unknown} {t('笔', 'calls')}</p>
  </Disclosure>
}

function RevisionProgress(props: RevisionProps) {
  const { t } = useLanguage()
  const { job, project, versions, show, showReport, recheck } = props
  const { source, origin, trial, latest, revised, chapters } = versions
  const { commission, data: { version }, refresh } = useWorkspace()
  const terms = commission?.info
  const bound = terms?.state === 'bound' && terms.project_id === project.id && terms.job_id === job.id
  const [drafts, setDrafts] = useState<{ first: Revision; current: Revision }>()
  const [ledger, setLedger] = useState<RevisionLedger>()
  const [loadError, setLoadError] = useState('')
  const [costError, setCostError] = useState('')
  const [retry, retryRead] = useState(0)
  const chapterOrder = JSON.stringify(job.chapter_ids)
  const fetchDrafts = useEffectEvent(async (signal: AbortSignal) => {
    async function manuscript(candidate: Candidate) {
      const { project: book } = await readWorkspace(project.id, candidate.revision_id, signal)
      if (!book || !book.candidates.some(c => c.id === candidate.id && c.job_id === job.id &&
          c.revision_id === candidate.revision_id) ||
          JSON.stringify(book.revision.chapters.map(c => c.id)) !== chapterOrder ||
          book.revision.chapters.some(c => !c.body.trim())) throw new Error('本版正文与原任务的章节不符。')
      return book.revision
    }
    const [first, current] = await Promise.all([manuscript(origin), latest === origin ? null : manuscript(latest)])
    if (!signal.aborted) { setDrafts({ first, current: current ?? first }); setLoadError('') }
  })
  useEffect(() => {
    const controller = new AbortController()
    void fetchDrafts(controller.signal).catch(err => {
      if (!controller.signal.aborted) setLoadError(explain(err))
    })
    return () => controller.abort()
  }, [origin.revision_id, latest.revision_id, chapterOrder, retry])

  const costKey = JSON.stringify([job.id, job.call_count, job.status, job.totals])
  const fetchLedger = useEffectEvent(async (signal: AbortSignal) => {
    const result = await readRevisionLedger(job, signal)
    if (!signal.aborted) { setLedger(result); setCostError('') }
  })
  useEffect(() => {
    if (job.status === 'running') return
    const controller = new AbortController()
    void fetchLedger(controller.signal).catch(err => {
      if (!controller.signal.aborted) setCostError(explain(err))
    })
    return () => controller.abort()
  }, [job.status, costKey, retry])

  function reload() {
    retryRead(n => n + 1)
    void refresh()
    void commission?.reload()
    recheck()
  }
  const check = <Button className="accent" onClick={reload}>{t('重查原任务', 'Reload original task')}</Button>
  if (loadError) return <p role="alert">{loadError} {check}</p>
  if (!drafts) return <p role="status">{t('正在核对四章初稿…', 'Reading the four original chapters…')}</p>
  const oldReview = project.reports.find(r => r.revision_id === origin.revision_id && !r.round)
  const review = revised.length === job.chapter_ids.length
    ? project.reports.find(r => r.revision_id === latest.revision_id) : undefined
  const delivered = commissionedCandidate(project, job)?.id === latest.id
  const { first, current } = drafts
  const done = revised.length
  const targets = revisionTargets(project.goal, current.chapters, done)
  const reads = job.chapter_ids.map(id => new Set(review?.responses.filter(r => r.chapter_id === id)
    .map(r => r.reader_id)).size)
  const countReads = reads.reduce((sum, number) => sum + number, 0)
  const originalLength = lengthOf(first.chapters)
  const currentLength = lengthOf(current.chapters)
  const unchanged = done === first.chapters.length && current.chapters.every((chapter, i) =>
    chapter.body === first.chapters[i].body)
  const delta = (amount: number) => amount === 0 ? t('已到目标', 'On target') :
    amount > 0 ? t('还差 ' + amount + ' 字', amount + ' short') : t('超出 ' + -amount + ' 字', -amount + ' over')
  const inRound = job.round > 1
  const waiting = job.status === 'paused' || job.status === 'waiting'
  const unverified = job.totals.unknown > 0 || Number(job.totals.reserved) > 0
  const existing = project.candidates.filter(c => c.job_id === job.id && c !== origin && c !== trial && !revised.includes(c))
  const consentKey = JSON.stringify([version, terms, project.id, project.idea, project.goal, job.id, job.stage,
    job.round, job.status, job.step_count, job.chapter_ids, job.done, job.remaining, job.missing, job.results, costKey])
  return <section className="fillProgress revisionProgress">
    <p><strong>{source.summary}</strong></p>
    <p className="small muted">{t('初稿', 'First draft')} {originalLength} / {project.goal} {t('字', 'characters')} · {delta(project.goal - originalLength)}</p>
    <div className="revisionChapters">
      {first.chapters.map((chapter, index) => {
        const original = count(chapter.body)
        const changed = index < done
        const target = targets[index - done]
        return <div key={chapter.id}>
          <span>{t('第 ' + (index + 1) + ' 章', 'Ch. ' + (index + 1))}</span>
          <span>{original} {t('字', 'chars')}</span>
          <span>{changed ? t('已修至 ', 'Now ') + count(current.chapters[index].body)
            : t('参考 ', 'Aim ') + target + ' · ' + delta(target - original)}</span>
          {review && <span>{t('复读 ', 'Read ')}{reads[index]}/2</span>}
        </div>
      })}
    </div>
    <div className="row draftActions">
      {show && <Button className="accent" onClick={() => show(origin.id)}>{t('查看四章初稿', 'Read original')}</Button>}
      {show && trial && <Button className="accent" onClick={() => show(trial.id)}>{t('查看试改稿', 'Read trial edit')}</Button>}
      {showReport && oldReview && <Button className="accent" onClick={() => showReport(oldReview.id)}>{t('查看首评', 'First review')}</Button>}
    </div>
    <Disclosure>
      <Summary>{t('原要求与初稿问题', 'Original brief and issues')}</Summary>
      <p className="revisionBrief" dir="auto">{project.idea}</p>
      <p>{oldReview?.judgment}</p>
      {oldReview?.issues.map(issue => <p className="small" key={issue.id}>
        <strong>{issue.kind}</strong>　{issue.impact} {issue.proposal}
      </p>)}
      <p className="small muted">{t('常规起草纠错已用。原稿、试改和纠错记录均保留。', 'Original drafts, trial edits and past corrections are retained.')}</p>
      {show && existing.map((draft, index) => <Button className="accent" key={draft.id} onClick={() => show(draft.id)}>
        {t('起草记录 ' + (index + 1), 'Draft ' + (index + 1))}
      </Button>)}
    </Disclosure>
    {inRound && <>
      <p><strong>{t('本轮已修 ', 'Revised ')}{done} / {job.chapter_ids.length} {t('章', 'chapters')}</strong>　{currentLength} {t('字', 'chars')} · {delta(project.goal - currentLength)}</p>
      <ProgressBar size="sm" value={done} maxValue={job.chapter_ids.length} aria-label={t('本轮修订进度', 'Revision progress')} />
      {unchanged ? <p className="warning">{t('四章正文与初稿相同，未通过。无需再复读或审稿。', 'All four chapters are unchanged. The draft did not pass. No further reading or review is needed.')}</p>
        : <p className="small">{t('独立复读 ', 'Reread ')}{countReads} / {job.chapter_ids.length * 2} {t('章次', 'readings')} · {review?.judgment
          ? t('整篇审稿已完成', 'Full review complete') : t('整篇审稿未完成', 'Full review incomplete')}</p>}
      {review?.comparison?.reason && review.comparison.reason !== job.reason && <p>{review.comparison.reason}</p>}
      {!unchanged && !delivered && waiting && <p className="warning">{review?.judgment
        ? job.missing.length ? t('已审稿，择稿尚未完成。', 'Reviewed. Final decision pending.') : t('复核未通过，原稿保留。', 'This version did not pass. The original is retained.')
        : t('复核未完成，已有稿件可查阅。', 'Review incomplete. Saved drafts are available.')}</p>}
      <div className="row draftActions">
        {show && done > 0 && <Button className="accent" onClick={() => show(latest.id)}>
          {delivered ? t('查看整篇候选', 'View full draft') : t('查看修订稿', 'Read revision')}
        </Button>}
        {showReport && review && <Button className="accent" onClick={() => showReport(review.id)}>{t('查看复读报告', 'Reread report')}</Button>}
      </div>
      {show && done > 1 && <Disclosure>
        <Summary>{t('逐章保存的版本', 'Chapter snapshots')}</Summary>
        {revised.map((draft, index) => <p key={draft.id} className="small">
          <Button className="accent" onClick={() => show(draft.id)}>{t('修订版 ' + (index + 1), 'Revision ' + (index + 1))}</Button>
          {chapters[index].summary}
        </p>)}
      </Disclosure>}
    </>}
    <p className="small">{t('真实委托已计 ', 'Live charges ')}¥{job.totals.effective}
      {bound && <> · {t('剩余上限 ', 'Remaining cap ')}¥{cny(remainingCommission(terms, job))}</>}</p>
    {ledger && !costError && job.status !== 'running' && <RevisionCosts ledger={ledger} events={props.events} />}
    {costError && <p role="alert">{costError} {check}</p>}
    {job.status === 'running' && <p className="small muted">{t('关页后仍会继续计费，暂停或结束可停止后续调用。', 'Closing the page does not stop billing. Pause or end the task to stop new calls.')}</p>}
    {waiting && !costError && (unverified || !bound || terms.reason || !hasCommissionBudget(terms, job) ||
        !versions.offer || !oldReview || ledger?.enough === false
      ? <p className="warning" role="status">{unverified ? t('费用待核，暂停补做。', 'Charges pending. Further attempts are paused.')
        : commission?.error || terms?.reason || (bound && (!hasCommissionBudget(terms, job) || ledger?.enough === false)
          ? t('额度不足，不能继续。', 'Insufficient budget.') : t('当前没有可确认的修订步骤。', 'No revision step available.'))} {check}</p>
      : props.resume && ledger && <RevisionConsent {...props} key={consentKey} />)}
  </section>
}

function RevisionConsent({ job, project, versions, resume, recheck }: RevisionProps) {
  const { t } = useLanguage()
  const { commission, refresh, data: { version }, busy } = useWorkspace()
  const terms = commission?.info
  const approval = revisionApproval(job)
  const [open, setOpen] = useState(false)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const consent = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const { offer, latest, trial } = versions

  async function verify(signal: AbortSignal) {
    const author = activeAccess()
    if (author?.role !== 'author' || !commission || !trial || !offer || offer.revision_id !== latest.revision_id) {
      throw new Error('本次修订的身份或版本不符。')
    }
    const [session, info, workspace, previous] = await Promise.all([
      readSession(), commission.reload(), readWorkspace(project.id, undefined, signal),
      readWorkspace(project.id, trial.revision_id, signal), readResumeCost(job, signal),
    ])
    if (activeAccess() !== author || !session.active || session.scope_key !== author.scope_key ||
        session.role !== author.role || !info || info.reason || JSON.stringify(info) !== JSON.stringify(terms) ||
        workspace.version !== version || workspace.project?.idea !== project.idea || previous.version !== version ||
        !previous.project?.candidates.some(c => c.job_id === job.id && c.id === trial.id && c.revision_id === trial.revision_id)) {
      throw new Error('身份、版本或费用已变化，请重新核对。')
    }
  }
  function invalidate(reason: unknown) {
    setOpen(false)
    setError(explain(reason))
    void refresh()
    recheck()
  }
  async function prepare() {
    if (checking) return
    setChecking(true)
    setError('')
    try {
      await verify(AbortSignal.timeout(15000))
      setOpen(true)
    } catch (err) { invalidate(err) }
    finally { setChecking(false) }
  }
  const watch = useEffectEvent(async (signal: AbortSignal) => {
    try { await verify(signal) }
    catch (err) { if (!signal.aborted) invalidate(err) }
  })
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: number
    async function update() {
      if (!document.hidden) await watch(signal)
      if (!signal.aborted) timer = window.setTimeout(update, 5000)
    }
    timer = window.setTimeout(update, 5000)
    consent.current?.focus()
    consent.current?.scrollIntoView({ block: 'start' })
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [open])
  if (terms?.state !== 'bound' || !offer || !resume || !approval) return null
  return open ? <div tabIndex={-1} className="revisionConsent" ref={consent}>
    <CommissionConsent terms={terms} resume disabled={busy} input={project.idea}
      revision={job.round === 1 ? 'start' : 'continue'}
      review={<>{t('已计 ', 'Charged ')}¥{job.totals.effective} · {t('剩余上限 ', 'Remaining cap ')}¥{cny(remainingCommission(terms, job))}
        <br />{offer.summary}</>}
      cancel={() => {
        setOpen(false)
        requestAnimationFrame(() => button.current?.focus())
      }}
      submit={(methods, live) => {
        setOpen(false)
        resume(methods, live, approval)
      }} />
  </div> : <>
    {error && <p role="alert">{error}</p>}
    <Button ref={button} className="primary" disabled={checking || busy} onClick={() => void prepare()}>
      {checking ? t('正在核对费用…', 'Checking charges…') : t('核对修订范围与费用', 'Check revision scope and charges')}
    </Button>
  </>
}
