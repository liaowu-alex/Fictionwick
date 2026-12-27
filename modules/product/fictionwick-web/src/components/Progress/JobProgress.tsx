import { useLanguage } from '../../i18n'
import { ProgressBar, Button, Disclosure, Summary, StatusChip } from '../../boardui'
import { useEffect, useLayoutEffect, useState, type Ref } from 'react'
import { FullProgress } from './FullProgress'
import { JobTiming } from './JobTiming'
import { ToolStepList } from './ToolStepList'
import { toolSteps } from './toolSteps'
import { Chevron } from '../../boardui/Chevron'
import { LiveFill } from '../Grant/FillGrant'
import { originalFill } from '../../services/jobs'
import { useWorkspace } from '../../stores/workspace'
import { explain, notes } from '../../utils/requests'
import { RiHistoryLine, RiPauseLine } from '@remixicon/react'
import type { Job, JobBrief, JobPage, Status, Trace } from '../../types/jobs'
import type { Candidate, Project } from '../../types/workspace'
import { useTools } from '../../router/useTools'
import { useJob } from '../../hooks/useJob'
import { commissionedCandidate, hasRevision } from '../../types/liveCommission'
import { release } from '../../stores/access'

function taskLabels(t: ReturnType<typeof useLanguage>['t']) {
  const labels: Record<Status, string> = {
    running: t('执行中', 'Running'), waiting: t('等待作者', 'Awaiting author'), failed: t('失败', 'Failed'), paused: t('已暂停', 'Paused'),
    cancelled: t('已结束', 'Ended'), ready: t('待采纳', 'Pending'), completed: t('已完成', 'Completed'),
  }
  const stages: Record<string, string> = {
    research: t('资料研究', 'Research'), editor: t('编辑', 'Editing'), reader: t('独立试读', 'Independent reading'), critic: t('审稿', 'Editor'), reread: t('独立复读', 'Independent reread'),
    prepare: t('准备', 'Prepare'), guard: t('核对授权', 'Check permissions'), human: t('等待补充', 'Needs input'), director: t('总监', 'Director'), planner: t('策划', 'Plan'), writer: t('写作', 'Write'), draft: t('起草', 'Draft'), verify: t('核验', 'Verify'), save: t('保存', 'Save'), handover: t('交付', 'Deliver'),
  }
  const scopes = { analysis: t('本版复盘', 'Insights'), full: t('全权委托', 'Delegation'), fill: t('补空章', 'Fill chapters'), extract: t('拆解', 'Analysis'), discuss: t('讨论', 'Discussion'), plan: t('构思', 'Outline'), chapter: t('单章', 'Chapter'), edit: t('选段修订', 'Passage revision'), review: t('试读', 'Reading') }

  const candidateLabels = {
    ready: labels.ready, stale: t('底稿已变化', 'Base draft changed'), held: t('暂停采纳', 'Acceptance paused'), needs_revision: t('候选待修', 'Needs revision'), accepted: t('已采纳', 'Accepted'), rejected: t('已退回', 'Returned'),
  }

  function candidateStatus(candidate: Candidate, project: Project) {
    if (candidate.status !== 'ready') return candidate.status
    if (candidate.base_id !== project.revision.id) return 'stale'
    return project.holds?.some(h => h.target_id === candidate.id && h.reason === 'recheck') ? 'held' : 'ready'
  }

  function statusLabel(job: JobBrief | Job, project?: Project) {
    if (job.scope === 'fill') return labels[job.status]
    if (release && job.mode === 'live' && job.scope === 'full') {
      if (job.status !== 'ready' || !project) return labels[job.status]
      const best = 'best_id' in job && project.candidates.find(c => c.job_id === job.id && c.id === job.best_id)
      if (best && best.status !== 'ready') return candidateLabels[best.status]
      if ('best_id' in job && !commissionedCandidate(project, job)) return t('待核对', 'Check delivery')
      return best ? candidateLabels[candidateStatus(best, project)] : labels[job.status]
    }
    const candidate = project?.candidates.find(c => c.job_id === job.id && c.scope === 'full' && c.status !== 'needs_revision')
      ?? project?.candidates.findLast(c => c.job_id === job.id)
    if (job.scope === 'full' && candidate?.status === 'needs_revision') return labels[job.status]
    return candidate && project ? candidateLabels[candidateStatus(candidate, project)] : labels[job.status]
  }

  function resultSummary(job: Job, project: Project) {
    return job.results.filter(result => !result.kind.startsWith('revision_')).map(result => {
      if (result.kind !== 'candidate') return result.summary
      const candidate = project.candidates.find(c => c.id === result.id && c.revision_id === result.revision_id &&
        (c.job_id === job.id || job.scope === 'review' && job.best_id === c.id))
      if (!candidate) return result.summary
      const status = candidateStatus(candidate, project)
      if (status === 'ready' || status === 'needs_revision') return result.summary
      const name = candidate.scope === 'full' ? t('整篇候选', 'Full draft') : candidate.span ? t('选段候选', 'Passage draft') : t('单章候选', 'Chapter draft')
      return `${name}${t('，', ', ')}${candidateLabels[status]}${status === 'stale' ? t('，仅供对照', ', comparison only') : ''}${t('。', '.')}`
    }).join(t('、', ', '))
  }

  return { scopes, stages, statusLabel, resultSummary }
}

export function HistoryList({ project, history, select, selected, load }: {
  project?: Project; history: JobPage; select: (id: string) => void; selected: string; load: (page: number) => void
}) {
  const { t } = useLanguage()
  const { scopes, statusLabel } = taskLabels(t)
  const { page, total_pages } = history.pagination
  return <section className="box history">
    <h3><RiHistoryLine />{t('任务记录', 'Task history')}</h3>
    {!history.items.length && <p className="muted">{t('还没有任务。', 'No tasks yet.')}</p>}
    <div className="scroll">
      {history.items.map(item => <Button key={item.id} className="spread"
        aria-pressed={item.id === selected} onClick={() => select(item.id)}>
        <span className="jobRecord">{item.mode === 'live' ? t('真实调用', 'Live') : t('演示', 'Demo')}　{scopes[item.scope]}
          <JobTiming job={item} />
        </span>
        <small>{statusLabel(item, project)}</small>
      </Button>)}
    </div>
    {total_pages > 1 && <div className="spread">
      <Button disabled={page === 1} onClick={() => load(page - 1)}>{t('上一页', 'Previous')}</Button>
      <span>{page} / {total_pages}</span>
      <Button disabled={page === total_pages} onClick={() => load(page + 1)}>{t('下一页', 'Next')}</Button>
    </div>}
  </section>
}

function Process({ events, job, project }: { events: Trace[]; job: Job; project: Project }) {
  const { t } = useLanguage()
  const { resultSummary } = taskLabels(t)
  const { visit } = useTools()
  const [expanded, setExpanded] = useState(false)
  // Preserve public review receipts for older tasks without tool events.
  const reviews = events.some(event => event.type === 'tool_call') ? [] : events.filter(event => event.type === 'review')
  return <>
    <div className="row">
      <Button className="accent" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        {expanded ? t('收起过程', 'Hide details') : t('过程与费用', 'Activity and cost')}<Chevron />
      </Button>
      <Button className="accent" onClick={() => visit('cost', { job_id: job.id })}>{t('查看本次调用明细', 'View call details')}</Button>
    </div>
    <div className={'reveal' + (expanded ? ' open' : '')} inert={!expanded}>
      <div>
        <div className="progressCosts">
          <div className="row small muted">
            {job.mode === 'demo' ? <span>{t('演示 ¥', 'Demo ¥')}{job.totals.demo}</span> : <>
              <span>{t('估价 ¥', 'Estimated ¥')}{job.totals.estimated}</span><span>{t('已核 ¥', 'Verified ¥')}{job.totals.actual}</span>
              <span>{t('已计 ¥', 'Charged ¥')}{job.totals.effective}</span><span>{t('预留 ¥', 'Reserved ¥')}{job.totals.reserved}</span>
              <span>{t('待核', 'Pending')} {job.totals.unknown} {t('笔', 'calls')}</span>
            </>}
          </div>
          <div className="row small muted">
            <span>{t('用时', 'Duration')} {(job.elapsed_ms / 1000).toFixed(2)} {t('秒', 's')}</span><span>{job.call_count} {t('次调用', 'calls')}</span>
            <span>{job.step_count} {t('步', 'steps')}</span><span>{job.length} {t('字', 'chars')}</span><span>{t(`修订 ${job.round} 轮`, `Revision round ${job.round}`)}</span>
          </div>
        </div>
        {job.results.length > 0 && <p className="small muted">{t('已保留', 'Kept')}　{resultSummary(job, project)}</p>}
        {reviews.map(event => <p key={event.seq} className="small">{event.summary}</p>)}
      </div>
    </div>
  </>
}

function FillProgress({ job, project }: { job: Job; project: Project }) {
  const { t } = useLanguage()
  const [initial] = useState(job)
  const [selection, setSelection] = useState<Awaited<ReturnType<typeof originalFill>>>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void originalFill(initial).then(s => { if (active) setSelection(s) })
      .catch(err => { if (active) setError(explain(err)) })
    return () => { active = false }
  }, [initial])
  return <section className="fillProgress">
    <p>{t('已写入', 'Saved')} {job.done.length} / {job.chapter_ids.length} {t('章，剩余', 'chapters, remaining')} {job.remaining.length} {t('章', 'chapters')}</p>
    <ProgressBar size="sm" value={job.done.length} maxValue={job.chapter_ids.length} aria-label={t('本次落稿进度', 'Writing progress')} />
    <p className="small muted">{t('累计正文', 'Total')} {job.length} {t('字　当前目标', 'chars · Current goal')} {project.goal} {t('字', 'chars')}</p>
    {error && <p role="alert">{error}</p>}
    {selection && <div className="line">
      <p>{job.results.find(r => r.kind === 'fill_selection')?.summary}</p>
      {selection.items.map(item => {
        const current = project.revision.chapters.find(c => c.id === item.id)
        const changed = !current || current.title !== item.title ||
          !job.done.includes(item.id) && !!current.body.trim()
        return <div key={item.id} className="spread small">
          <span>{t(`第 ${item.number} 章`, `Chapter ${item.number}`)}　{item.title}</span>
          <span className={changed ? 'warning' : 'muted'}>{job.done.includes(item.id)
            ? t('已写入', 'Saved') : changed ? t('已变动，未写入', 'Changed, not applied') : t('未写入', 'Not applied')}</span>
        </div>
      })}
      <Disclosure><Summary>{t('原授权章号与标识', 'Originally authorized chapters and IDs')}</Summary>
        {selection.items.map(item => <p className="small muted" key={item.id}>{t(`第 ${item.number} 章`, `Chapter ${item.number}`)}　{item.id}</p>)}
      </Disclosure>
    </div>}
    {job.status === 'running' && <p className="small muted">{t('关页后继续运行，暂停或结束请等待回执。', 'Closing this page keeps the task running. Wait for confirmation after pausing or ending.')}</p>}
  </section>
}

export function JobProgress({ project, id, showPlan, showReport, showNote, showCandidate, historyOpen, onChange, onReadyChange, onRunningChange, ref, heldHeight, compact }: {
  project: Project; id: string; showPlan?: (id: string) => void; showReport?: (id: string) => void
  showCandidate?: (id: string, reportId?: string) => void; showNote?: (id: string) => void; historyOpen: boolean; onChange: () => void
  onReadyChange?: (ready: boolean) => void
  onRunningChange?: (running: boolean) => void
  compact?: boolean
  ref?: Ref<HTMLElement>; heldHeight?: number
}) {
  const { t } = useLanguage()
  const { scopes, stages, statusLabel } = taskLabels(t)
  const { job, error, controlError, retry, events, pending, control } = useJob(project.id, id)
  const ready = !!job || !!error
  useLayoutEffect(() => {
    if (!ready || !onReadyChange) return
    onReadyChange(true)
    return () => onReadyChange(false)
  }, [ready, onReadyChange])
  const { data: { config_version, version } } = useWorkspace()
  const { visit, tool } = useTools()
  const observation = job?.results.find(r => r.kind === 'observation')
  const staleAnalysis = observation && project.observations.some(row => row.supersedes === observation.id)
  const delegated = project.plans.find(p => p.recommendations.some(r => r.job_id === id))
  const choice = delegated?.recommendations.find(r => r.job_id === id)
  const [confirm, setConfirm] = useState<'cancel' | 'resume'>()
  const note = job?.results.find(r => r.kind === 'note')
  const deliveredRevision = release && job?.mode === 'live' ? commissionedCandidate(project, job)?.revision_id : undefined
  const review = job?.results.findLast(r => r.kind === 'review' && (!deliveredRevision || r.revision_id === deliveredRevision) &&
    project.reports.some(report => report.id === r.id && report.revision_id === r.revision_id))
  const report = project.reports.find(r => r.id === review?.id)
  const reportAction = review && showReport && <Button className="accent" onClick={() => showReport(review.id)}>
    {t('查看', 'View ')}{report?.source_review_id ? t('重审', 'New review')
      : job?.round && report?.previous_review_id ? t('复读', 'Reread') : t('试读', 'Reading')}{t('报告', ' report')}
  </Button>
  const plan = project.plans.find(item => job?.results.some(r => r.id === item.id))
  const reply = project.messages.findLast(message => message.author === 'director' && job?.results.some(r => r.id === message.id))
  const delivered = job && ['ready', 'completed', 'cancelled'].includes(job.status)
  const steps = job ? toolSteps(events, job, t) : []
  const candidate = job?.status === 'waiting' && job.pending_approval
    ? project.candidates.find(c => c.job_id === id && c.id === job.pending_approval?.candidate_id)
    : (delivered && project.candidates.find(c => c.job_id === id && c.id === job.best_id))
    || project.candidates.findLast(c => c.job_id === id)
  const chapterNumber = project.revision.chapters.findIndex(c => job?.chapter_ids?.includes(c.id)) + 1
  const fill = job?.scope === 'fill'
  const full = job?.scope === 'full'
  const stoppable = job && (!candidate || fill || full) && ['running', 'paused', 'failed', 'waiting'].includes(job.status)
  const running = !!stoppable && job?.status === 'running' && !pending
  useLayoutEffect(() => {
    onRunningChange?.(running)
    return () => onRunningChange?.(false)
  }, [onRunningChange, running])
  const waiting = { cancel: t('已请求停止', 'Stop requested'), pause: t('已请求暂停', 'Pause requested'), resume: t('已请求继续', 'Resume requested') }

  const [inspect, setInspect] = useState(false)
  // A follow-up question is a normal turn in a conversation. Keep the receipt
  // available without putting operational controls in front of the question.
  const canFold = compact && (job?.scope === 'discuss' || (job?.scope === 'edit' && !!candidate && candidate.status !== 'needs_revision') || (job?.scope === 'plan' && plan &&
    plan.id === project.plans.at(-1)?.id && job.status === 'completed')) && job.mode === 'demo' &&
    (job.status === 'completed' || job.status === 'waiting' || job.scope === 'edit' && delivered) && !job.pending_approval &&
    !error && !controlError && !confirm && !pending
  const activity = <ToolStepList rows={steps} delivered={!!delivered && !canFold} />
  const body = <>
    {error && <p role="alert">{error} <Button onClick={retry}>{t('重试', 'Retry')}</Button></p>}
    {controlError && <p role="alert">{controlError}</p>}
    {!job ? !error && <p className="loading">{t('正在读取进度…', 'Checking progress…')}</p> : <>
      <div className="spread jobHeading">
        <h3>{scopes[job.scope]}{t('进度', ' progress')}　{hasRevision(job) && ['writer', 'draft', 'revise_once'].includes(job.stage)
          ? t('修订', 'Revision') : job.stage === 'writer' && (job.scope === 'edit' || job.round > 0)
          ? t('写作复核', 'Writing review') : job.stage === 'reader' && job.round ? t('独立复读', 'Independent reread') : stages[job.stage] || ''}</h3>
        <StatusChip role="status" data-state={job.status}>{pending ? waiting[pending] + t('，等待回执', ', awaiting confirmation') : statusLabel(job, project)}</StatusChip>
      </div>
      {!delivered && <JobTiming job={job} />}
      {job.mode === 'live' && notes(project.id).get('recovered') === job.id &&
        <p className="small muted" role="status">{t('连接曾中断，已按回执找回原任务。', 'Connection lost. The original task was recovered using its receipt.')}</p>}
      {job.status !== 'running' && activity}
      {staleAnalysis && <p className="warning">{t('原观察已修正，旧复盘仅供对照。', 'Observation updated. Earlier insights are for comparison only.')}</p>}
      {observation && tool !== 'feedback' && <Button className="accent"
        onClick={() => visit('feedback', { observation_id: observation.id })}>{t('查看原数与复盘', 'Data and insights')}</Button>}
      {review && !full && <div className="spread">
        <span>{t('已读齐', 'Completed')} {job.done.length} / {job.chapter_ids.length} {t('章', 'chapters')}</span>
        {reportAction}
      </div>}
      {report?.source_review_id && <>
        <p>{t('沿用原委托　已修订', 'Original delegation · Revised')} {job.round} {t('轮　起草纠错', 'rounds · Draft correction · ')}{job.correction_used ? t('已用一次', 'Used once') : t('尚未使用', 'Unused')}</p>
        {job.edit_budgets.map(b => <p key={b.chapter_id} className="small muted">
          {project.revision.chapters.find(c => c.id === b.chapter_id)?.title}　{t('原章', 'Original chapter')} {b.original_length} {t('字，已授权累计改动', 'chars, approved changes')} {Math.round(b.ratio * b.original_length)} {t('字', 'chars')}
        </p>)}
        {showCandidate && job.best_id && project.candidates.some(c => c.id === job.best_id &&
          c.revision_id === report.revision_id) && <Button className="accent"
          onClick={() => showCandidate(job.best_id!, report.id)}>{t('查看重审候选', 'View reassessed draft')}</Button>}
      </>}
      {fill && <FillProgress job={job} project={project} />}
      {full && <FullProgress key={JSON.stringify([job.id, job.status, job.pending_approval, config_version, job.pending_approval && version])} recheck={retry}
        job={job} project={project} events={events} candidate={candidate} show={showCandidate && (candidateId => {
          const version = project.candidates.find(c => c.id === candidateId)?.revision_id
          showCandidate(candidateId, job.results.find(r => r.kind === 'review' && r.revision_id === version)?.id)
        })} showReport={showReport} reportAction={reportAction}
        resume={stoppable && !confirm && !pending && job.status !== 'running' && !(error && (hasRevision(job) || job.pending_approval)) ? async (methods, live, revision, approval) => {
          await control('resume', live, methods, revision, approval)
          onChange()
        } : undefined} />}
      {!full && candidate?.scope === 'full' && showCandidate && <Button className="accent"
        onClick={() => showCandidate(candidate.id)}>{t('查看候选副本', 'View draft copy')}</Button>}
      {!full && !review && !fill && chapterNumber > 0 && <p>{t(`第 ${chapterNumber} 章`, `Chapter ${chapterNumber}`)}　{job.length} {t('字', 'chars')}{candidate ? t('（含候选）', ' (including candidate)') : ''}</p>}
      <div className="jobOutcome">
        {!staleAnalysis && job.reason && !(job.status === 'waiting' && job.pending_approval?.impact === job.reason) && !controlError.startsWith(job.reason) && <p>{job.reason}</p>}
        {choice && <p className="note"><strong>{t('本次代选「', 'Director’s choice “')}{delegated?.styles.find(s => s.id === choice.style_id)?.name}{t('」', '”')}</strong>{' '}
          {choice.reason}</p>}
        {job.status !== 'running' && job.missing.length > 0 && <p>{t('未完成', 'Incomplete')}　{job.missing.map(s => stages[s] || s).join(t('、', ', '))}</p>}
        {historyOpen && reply && <Button className="accent" onClick={() =>
          document.getElementById(reply.id)?.scrollIntoView({ block: 'center' })}>{t('定位本次回复', 'Find reply')}</Button>}
      </div>
      {delivered && <JobTiming job={job} replyAt={reply?.at} />}
      <div className="spread jobCostRow">
        <small className="muted">{job.mode === 'demo' ? t('演示费用 ¥', 'Demo ¥') + job.totals.demo + t('，不扣费', ', no charge')
          : t('真实调用　已计 ¥', 'Live · Charged ¥') + job.totals.effective + t('，预留 ¥', ', reserved ¥') + job.totals.reserved}</small>
        {note && showNote && <Button className="primary" disabled={!project.cards.some(c => c.id === note.id)}
          onClick={() => showNote(note.id)}>{t('查看新手记', 'View new note')}</Button>}
        {plan && showPlan && <Button className="primary" onClick={() => showPlan(plan.id)}>{t('查看构思', 'View outline')}</Button>}
      </div>
      {/* The conversation follows its bottom edge as reports arrive.
          Keep active calls next to Pause even when the review grows tall. */}
      {job.status === 'running' && activity}
      {fill && !stoppable && job.status === 'cancelled' && showPlan &&
        project.plans.some(p => p.confirmed && !p.stale) &&
        <Button className="accent" onClick={() => showPlan(project.plans.find(p => p.confirmed)!.id)}>
          {t('重新选择空章并授权', 'Reselect and authorize chapters')}
        </Button>}
      {stoppable && !pending && (confirm
        ? <div className="row">
            {confirm === 'resume' && job.mode === 'live'
              ? <LiveFill key={config_version} ids={job.remaining} disabled={false} resume
                authorize={async live => { setConfirm(undefined); await control('resume', live); onChange() }} />
              : <><p className="muted">{confirm === 'cancel' ? t('结束本次任务，保留已保存的结果和费用。结束后不能继续。', 'End this task and keep saved results and costs. You cannot resume it.')
              : fill ? t('沿用原清单，只补剩余空章。演示不扣费，通过后写入正文。', 'Complete only the remaining chapters on the original list. This free demo saves approved text.')
              : review ? t('按原读者配置和终点只补未完成的步骤，已提交反应与轮数保留。演示不扣费。', 'Keep the original readers, endpoint, reactions and rounds. Only missing steps run in this free demo.')
              : t('沿用原任务继续演示。真实模式下未完成的步骤可能再次收费。', 'Resume this demo. Unfinished steps may incur additional charges in live mode.')}</p>
            <Button className="primary" onClick={async () => {
              setConfirm(undefined)
              await control(confirm)
              onChange()
            }}>{confirm === 'cancel' ? t('确认结束', 'Confirm end') : t('确认继续', 'Confirm resume')}</Button>
            </>}
            <Button onClick={() => setConfirm(undefined)}>{t('返回', 'Back')}</Button>
          </div>
        : <div className="row">
            {job.status === 'running'
              ? <Button className="secondary" onClick={async () => { await control('pause'); onChange() }}>
                  <RiPauseLine />{t('暂停任务', 'Pause')}</Button>
              : !full && !observation && (job.mode === 'demo' || fill) && !candidate && <Button className="secondary" onClick={() => setConfirm('resume')}>{review ? t('只补缺项', 'Finish missing steps') : t('继续执行', 'Resume')}</Button>}
            <Button className="accent" data-stop-job onClick={() => setConfirm('cancel')}>{t('结束任务', 'End task')}</Button>
          </div>)}
      <Process job={job} events={events} project={project} />
    </>}
  </>
  return <section className={canFold ? 'discussionLog' : 'box inlineStage progress'} ref={ref}
    style={heldHeight === undefined ? undefined : { height: heldHeight, overflow: 'clip' }}>
    {canFold ? <>
      <Button aria-expanded={inspect} title={t('讨论进度与费用', 'Discussion progress and cost')} onClick={() => setInspect(!inspect)}>
        {inspect ? t('收起详情', 'Hide details') : t('本轮详情', 'Details')}<Chevron />
      </Button>
      {!inspect && steps.length > 0 && <small className="muted toolStepsRecap">
        {t(`${steps.length} 项调用`, `${steps.length} tool ${steps.length === 1 ? 'call' : 'calls'}`)}
      </small>}
      {inspect && <div className="box inlineStage progress">{body}</div>}
    </> : body}
  </section>
}
