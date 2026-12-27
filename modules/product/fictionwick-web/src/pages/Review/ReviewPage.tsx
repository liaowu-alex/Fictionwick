import { StoryTerm } from '../../components/Manuscript/StoryTerm'
import { useLanguage } from '../../i18n'
import { Button, Input, Select, StatusChip } from '../../boardui'
import { useEffect, useState } from 'react'
import { RiArrowLeftLine, RiGlassesLine, RiAlertLine } from '@remixicon/react'
import { EditGrant } from '../../components/Grant/EditGrant'
import { modelName } from '../../components/Shell/Billing'
import { useCalls } from '../../hooks/useCalls'
import { readWorkspace } from '../../services/workspaces'
import { scoped } from '../../stores/access'
import { useWorkspace } from '../../stores/workspace'
import { duplicatePerspective } from '../../types/review'
import type { Issue, Reaction, Review } from '../../types/review'
import type { JobPage } from '../../types/jobs'
import type { Project, Revision, Span } from '../../types/workspace'
import { explain, notes } from '../../utils/requests'

interface PageProps {
  history?: JobPage
  project: Project
  chapter: string
  initial?: string
  previous?: string
  close: () => void
  begin: () => void
}

function ReadingGrant({ project, chapter, prior, submitted }: {
  project: Project; chapter: string; prior?: Review; submitted: () => void
}) {
  const { t } = useLanguage()
  const { data: { models, reader_options, config_version }, busy, run } = useWorkspace()
  const ledger = useCalls()
  const { revision, history } = project
  const { chapters } = revision
  const routes = scoped ? reader_options ?? [] : models.flatMap(model => model.readers)
    .sort((a, b) => a.id.localeCompare(b.id, 'zh-CN', { numeric: true }))
  const [ids, setIds] = useState(() => prior?.readers.map(r => r.id) ?? (scoped ? [] : routes.map(r => r.id)))
  const [endpoint, setEndpoint] = useState(prior?.endpoint_id ?? chapter)
  const selected = routes.filter(r => ids.includes(r.id))
  const repeated = duplicatePerspective(selected)
  const shortage = scoped && new Set(routes.map(r => JSON.stringify([r.model_id, r.preference.trim()]))).size < 2
  const changed = prior?.readers.some(p => !routes.some(r => r.id === p.id &&
    r.model_id === p.model_id && r.preference === p.preference))
  const end = chapters.findIndex(c => c.id === endpoint)
  const gap = chapters.findIndex(c => !c.body.trim())
  const blocked = end < 0 || (gap >= 0 && end >= gap)
  const disabled = busy || blocked || repeated || changed || selected.length < 2 || selected.length !== ids.length
  const previous = project.reports.findLast(r => r.revision_id === revision.id &&
    r.previous_review_id === prior?.id && r.endpoint_id === endpoint &&
    r.readers.length === ids.length && r.readers.every((p, i) => p.id === ids[i] &&
      selected.some(s => s.id === p.id && s.model_id === p.model_id && s.preference === p.preference)))
  const redo = previous && notes(project.id).get('review.' + previous.id)
  const calls = 2 * ((end + 1) * selected.length + 1) + 1
  function role(name: 'director' | 'critic') {
    const model = models.find(m => m.routes.includes(name))
    return model ? modelName(model) : t('未配置', 'Unassigned')
  }
  return <form className="box stack readingGrant" onSubmit={async e => {
    e.preventDefault()
    if (!disabled && await run({ revision_id: revision.id, endpoint_id: endpoint, reader_ids: ids,
      config_version: scoped ? config_version : undefined,
      previous_review_id: prior?.id, redo_of: redo || undefined })) submitted()
  }}>
    <div className="spread">
      <h3>{prior ? t('按原配置从头复读', 'Reread with original settings') : t('试读范围', 'Reading scope')}　{t(`第 ${history.indexOf(revision.id) + 1} 版`, `Version ${history.indexOf(revision.id) + 1}`)}</h3>
      <Select aria-label={t('试读终点', 'Read through')} value={endpoint} disabled={busy || !!prior} onChange={e => setEndpoint(e.target.value)}>
        {chapters.map((c, i) => <option value={c.id} key={c.id} disabled={gap >= 0 && gap <= i}>
          {t(`读到第 ${i + 1} 章`, `Through Chapter ${i + 1}`)}　{c.title}
        </option>)}
      </Select>
    </div>
    {gap >= 0 && <p className="reviewWarning"><RiAlertLine /> {t(`第 ${gap + 1} 章为空，请补齐正文` + (gap > 0 ? `或改选前 ${gap} 章` : '') + '。', `Chapter ${gap + 1} is empty. Add text` + (gap > 0 ? ` or stop at Chapter ${gap}` : '') + '.')}</p>}
    <p>{t(`从第 1 章读到第 ${end + 1} 章。每位读者只看已读正文和自己本轮的反应。收齐后再审稿。`, `Through Chapter ${end + 1}. Each reader sees only the text read so far and their own reactions. Editorial review starts after all readers finish.`)}</p>
    <div className="spread">
      <h3>{t('读者视角', 'Reader profiles')}</h3>
      <span className="muted small">{t(`已选 ${selected.length} 位`, `${selected.length} selected`)}</span>
    </div>
    <div className="readerRoutes">
      {routes.map(r => <label className="row" key={r.id}>
        <Input type="checkbox" disabled={busy || !!prior} checked={ids.includes(r.id)}
          onChange={e => {
            const checked = e.target.checked
            setIds(current => checked ? [...current, r.id] : current.filter(id => id !== r.id))
          }} />
        <strong>{r.preference}</strong><span className="muted small">{t('读者', 'Reader')} {r.id}　{scoped
          ? r.model_id : modelName(models.find(m => m.id === r.model_id)!)}</span>
      </label>)}
    </div>
    {scoped && !!ids.length && <p className="small muted">{t('试读顺序', 'Reading order')}　{ids.map(id =>
      routes.find(r => r.id === id)?.preference ?? t('缺少读者', 'Reader missing')).join(' → ')}</p>}
    {changed && <p className="reviewWarning">{t('读者配置已变，不能沿用旧报告复读。请恢复原配置或另开试读。', 'Readers changed. Restore the original setup or start a new reading.')}</p>}
    {shortage ? <p className="reviewWarning" role="alert">{t('可用读者不足，至少需要两个独立视角。同一模型须有不同偏好。', 'Choose at least two independent viewpoints. Readers on the same model need different preferences.')}</p>
      : repeated || selected.length < 2 ? <p className={repeated ? 'reviewWarning' : 'muted'}>
        {t('请至少选择两个视角。同一模型请选不同的阅读偏好。', 'Select at least two readers with different preferences if using the same model.')}</p> : null}
    <div className="small muted">
      <p>{t('总监', 'Director')}　{role('director')}　　{t('审稿', 'Editor')}　{role('critic')}</p>
      <p>{t('本机演示', 'Local demo')}{!blocked && t('预计 ', 'About ') + calls + t(' 次调用', ' calls')}{t('，合计 ¥0，不外发、不扣费。', ', ¥0 total. No external requests or charges.')}{ledger.data && t('工作区共用月额度 ¥', 'Shared monthly budget ¥') + ledger.data.monthly_cny + '。'}</p>
      <p>{t('关闭网页后任务继续。要停止请在任务记录中暂停或结束。', 'Tasks continue when this page closes. Pause or stop in task history.')}</p>
    </div>
    <div className="row">
      <Button className="primary" disabled={disabled}>
        {prior ? t('确认复读', 'Confirm reread') : previous && redo ? t('确认重新试读', 'Confirm new reading') : t('开始试读', 'Start reading')}
      </Button>
      {previous && <small className="muted">{redo ? t('重新试读会另建任务。', 'A new reading creates a separate task.') : t('同版同配置会打开原任务。', 'The same version and settings reopen the existing task.')}</small>}
    </div>
  </form>
}

function ReaderReaction({ reaction, report }: { reaction: Reaction; report: Review }) {
  const { t } = useLanguage()
  const profile = report.readers.find(r => r.id === reaction.reader_id)
  return <div className="reaction">
    <h3>{profile?.preference} <small className="muted">{reaction.reader_id}</small></h3>
    <div>
      <p>{reaction.feeling}</p>
      {reaction.question && <p>{t('疑问', 'Questions')}　{reaction.question}</p>}
      {reaction.fulfillment && <p>{t('兑现', 'Payoff')}　{reaction.fulfillment}</p>}
      {reaction.willing !== null && <small className={reaction.willing ? 'saved' : 'warning'}>
        {reaction.willing ? t('愿意继续读', 'Keep reading') : t('想在这里停下', 'Stop here')}
      </small>}
    </div>
  </div>
}

function ChapterResults({ report, source, canEdit, edit }: {
  report: Review; source: Revision; canEdit: boolean; edit: (issue: Issue) => void
}) {
  const { t } = useLanguage()
  const { chapters, paywall } = source
  const end = chapters.findIndex(c => c.id === report.endpoint_id)
  const free = paywall.mode === 'follow_chapter' ? chapters.findIndex(c => c.id === paywall.free_end_id)
    : paywall.mode === 'fixed_order' ? (paywall.first_paid ?? 1) - 2 : -1
  const observations = report.issues.filter(issue => !issue.evidence[0]?.span)
  return <>
    {chapters.slice(0, end + 1).map((c, i) => {
      const rows = report.responses.filter(r => r.chapter_id === c.id)
      const paragraphs = new Map<number, Span>()
      for (const row of rows) {
        const span = row.evidence[0]?.span
        if (span) paragraphs.set(span.start, span)
      }
      const missing = report.readers.filter(p => !rows.some(r => r.reader_id === p.id))
      return <section key={c.id} className="box stack">
        <div className="spread">
          <h2>{t(`第 ${i + 1} 章`, `Chapter ${i + 1}`)}　{c.title}</h2>
          {i === free && <StatusChip>{t('免费末章', 'Last free chapter')}</StatusChip>}
          {paywall.mode !== 'free' && i === free + 1 && <StatusChip>{t('收费起点', 'First paid chapter')}</StatusChip>}
        </div>
        {Array.from(paragraphs.values()).map((span, index) => <section className="readParagraph" key={span.start}>
          <small className="muted">{t('第', 'Paragraph')} {index + 1} {t('段　原文', ' · Source')}</small>
          <blockquote className="reading">{span.text}</blockquote>
          {rows.filter(r => r.evidence[0]?.span?.start === span.start).map(r =>
            <ReaderReaction key={r.reader_id} report={report} reaction={r} />)}
          {report.issues.filter(issue => issue.evidence[0]?.span?.chapter_id === c.id &&
            issue.evidence[0]?.span?.start === span.start).map(issue =>
              <div className="issue" key={issue.id}>
                <h3 className={issue.kind === '硬冲突' ? 'reviewWarning' : ''}>{t('审稿', 'Editor')}　<StoryTerm kind={issue.kind} /></h3>
                <p>{issue.impact}</p><p>{t('建议', 'Suggestion')}　{issue.proposal}</p><p className="muted">{issue.resolution}</p>
                {canEdit && <Button className="accent" onClick={() => edit(issue)}>{t('按建议改写此段', 'Rewrite this passage')}</Button>}
              </div>)}
        </section>)}
        {missing.length > 0 && <p className="reviewWarning">{t('未完成', 'Incomplete')}　{missing.map(r => r.preference).join(t('、', ', '))}</p>}
      </section>
    })}
    {!!observations.length && <section className="box stack">
      <h3>{t('未定位的观察', 'General observations')}</h3>
      {observations.map(issue => <div key={issue.id}>
        <p><StoryTerm kind={issue.kind} />　{issue.impact}</p><p>{issue.proposal}　{issue.resolution}</p>
      </div>)}
    </section>}
  </>
}

function Report({ project, report, edit }: { project: Project; report: Review; edit?: (issue: Issue) => void }) {
  const { t } = useLanguage()
  const [source, setSource] = useState<Revision>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const current = project.revision.id === report.revision_id
  const revision = current ? project.revision : source
  useEffect(() => {
    if (current) return
    let active = true
    void readWorkspace(project.id, report.revision_id).then(data => {
      if (active) setSource(data.project!.revision)
    }).catch(err => { if (active) setError(explain(err)) })
    return () => { active = false }
  }, [current, project.id, report.revision_id, retry])
  return <section className="stack">
    <div className="spread">
      <h2>{project.history.includes(report.revision_id) ? t(`第 ${(project.history.indexOf(report.revision_id) + 1)} 版`, `Version ${(project.history.indexOf(report.revision_id) + 1)}`) : report.round ? t(`第 ${report.round} 轮修订稿`, `Revision ${report.round}`) : t('整篇候选', 'Full draft')}　{report.source_review_id ? t('重审', 'New review') : report.previous_review_id ? t('复读', 'Reread') : t('试读', 'Reading')}{t('报告', ' report')}</h2>
      {report.status === 'complete' ? <small className="saved">{t('已完成', 'Completed')}</small> :
        <small className="warning">{report.status === 'partial' ? t('未完成，结果待核', 'Incomplete, pending review') : t('已过期，请重读', 'Outdated. Reread needed.')}</small>}
    </div>
    <small className="muted">{report.readers.map(r => r.preference + '（' + r.model_id + '）').join('　')}</small>
    {report.judgment && <p>{report.judgment}</p>}
    {error && <p role="alert">{error}<Button onClick={() => { setError(''); setRetry(n => n + 1) }}>{t('重新载入原版', 'Reload original')}</Button></p>}
    {revision && <ChapterResults report={report} source={revision}
      canEdit={current && report.status === 'complete' && !!edit} edit={issue => edit?.(issue)} />}
  </section>
}

function ChangedPassage({ earlier, report, project }: { earlier: Review; report: Review; project: Project }) {
  const { t } = useLanguage()
  const candidates = project.candidates.filter(c => c.status === 'accepted' && c.base_id === earlier.revision_id &&
    c.span && earlier.issues.some(issue => {
      const span = issue.evidence[0]?.span
      return span && span.chapter_id === c.span?.chapter_id && span.start === c.span.start && span.end === c.span.end
    }))
  const selected = candidates.length === 1 ? candidates[0] : undefined
  const before = selected?.span, after = selected?.changes[0]?.span
  if (!before || !after) return <p className="reviewWarning">{t('改动位置无法一一对应，请核对两份报告。', 'Edits do not match exactly. Check both reports.')}</p>
  const sides = [
    { label: t('改前反应', 'Before'), source: earlier, span: before },
    { label: t('改后反应', 'After'), source: report, span: after },
  ]
  return <section className="box compareText passage">
    {sides.map(({ label, source, span }) => {
      const rows = source.responses.filter(r => {
        const position = r.evidence[0]?.span
        return position && position.revision_id === source.revision_id && position.chapter_id === span.chapter_id &&
          position.start < span.end && position.end > span.start
      })
      const incomplete = source.readers.some(r => rows.filter(row => row.reader_id === r.id).length !== 1)
      return <div key={source.id}>
        <h3>{label}　{t(`第 ${project.history.indexOf(source.revision_id) + 1} 版`, `Version ${project.history.indexOf(source.revision_id) + 1}`)}</h3>
        <p className="reading">{span.text}</p>
        {incomplete && <p className="reviewWarning">{t('段落与反应未能一一对应，待核对。', 'Paragraphs and reactions do not match. Review needed.')}</p>}
        {rows.map(r => <ReaderReaction key={r.reader_id + '.' + r.evidence[0].span!.start} report={source} reaction={r} />)}
      </div>
    })}
  </section>
}

export function ReviewPage({ project, history, chapter, initial, previous, close, begin }: PageProps) {
  const { t } = useLanguage()
  const { data: { config_version } } = useWorkspace()
  const { reports } = project
  const [selected, select] = useState(initial)
  const canRead = project.revision.chapters.some(c => c.body.trim())
  const [grant, setGrant] = useState(() => canRead && (!!previous || !reports.length ||
    !initial && project.revision.chapters.some(c => !c.body.trim())))
  const [priorId, setPriorId] = useState(previous)
  const [issue, setIssue] = useState<Issue>()
  const prior = reports.find(r => r.id === priorId)
  const report = selected ? reports.find(r => r.id === selected) : reports.at(-1)
  const jobId = report && project.candidates.find(c => c.revision_id === report.revision_id)?.job_id
  const demo = jobId && history?.items.some(job => job.id === jobId && job.mode === 'demo')
  const live = jobId && history?.items.some(job => job.id === jobId && job.mode === 'live')
  const earlier = reports.find(r => r.id === report?.previous_review_id)
  const original = reports.find(r => r.id === report?.source_review_id)
  const comparison = report?.comparison
  const span = issue?.evidence[0]?.span
  return <>
    <div className="spread chapterPanel">
      <Button onClick={close}><RiArrowLeftLine />{t('返回正文', 'Back to text')}</Button>
      {canRead && !!reports.length && <Button className="accent" onClick={() => { setPriorId(undefined); setGrant(!grant) }}>
        {grant ? t('收起范围', 'Hide scope') : t('选择试读范围', 'Set reading scope')}
      </Button>}
    </div>
    <section className="scroll manuscript reviewPage">
      <article className="page stack">
        <div className="spread">
          <h1>{t('独立试读', 'Independent reading')}</h1>
          {!!reports.length && <Select aria-label={t('选择报告', 'Select report')} value={report?.id}
            onChange={e => { select(e.target.value); setIssue(undefined) }}>
            {reports.map((r, i) => <option value={r.id} key={r.id}>
              {t(`第 ${i + 1} 次`, `#${i + 1}`)}　{r.source_review_id ? t('重审', 'New review') : r.previous_review_id ? t('复读', 'Reread') : t('试读', 'Reading')}　{r.status === 'partial' ? t('未完成', 'Incomplete') : r.status === 'stale' ? t('已过期', 'Outdated') : t('已完成', 'Completed')}
            </option>)}
          </Select>}
        </div>
        {demo && <small className="muted demoSource">{t('离线演示 · 读者与审稿意见均为模拟，未调用外部模型。', 'Offline demo · Reader reactions and editorial feedback are simulated. No external model was used.')}</small>}
        {live && <small className="muted">{t('真实委托，试读和审稿由模型完成。', 'Live commission with model readers and editorial review.')}</small>}
        {grant && <ReadingGrant key={JSON.stringify([config_version, project.revision.id, priorId])}
          project={project} chapter={chapter} prior={prior} submitted={() => {
          begin(); select(undefined); setIssue(undefined); setPriorId(undefined); setGrant(false)
        }} />}
        {issue && span && <EditGrant key={issue.id} issue={issue} project={project} span={span}
          close={() => setIssue(undefined)} submitted={() => { begin(); close() }} />}
        {comparison && <div className="note">
          <h3>{comparison.improved ? t('有改善', 'Improved') : t('未见改善', 'No improvement')}　{{
            current: t('推荐新稿', 'New draft recommended'), previous: t('推荐旧稿', 'Earlier draft recommended'), undetermined: t('暂不推荐', 'No recommendation')
          }[comparison.recommendation]}</h3>
          <p>{comparison.reason}</p>
        </div>}
        {earlier && !comparison && <p className="reviewWarning">{t('复读尚未核实，暂不推荐新稿。', 'Reread pending. No recommendation for the new version yet.')}</p>}
        {earlier && report && !report.round && <ChangedPassage project={project} earlier={earlier} report={report} />}
        {earlier && !!report?.round && <div className="row">
          <Button className="accent" onClick={() => select(earlier.id)}>{t('查看', 'View ')}{earlier.round ? t('上一轮复读', 'previous reread') : t('首评', 'Initial review')}{t('报告', ' report')}</Button>
          <span className="small muted">{t('本轮沿用原读者与终点，从第一章独立复读。', 'Each reader rereads from Chapter 1 to the same endpoint independently.')}</span>
        </div>}
        {original && <div><Button className="accent" onClick={() => select(original.id)}>{t('查看重审前的原报告', 'View the report before reassessment')}</Button></div>}
        {report && <Report key={report.id} report={report} project={project} edit={setIssue} />}
        {earlier && <section className="stack">
          <h2>{t('改前完整报告', 'Original report')}</h2>
          <Report key={earlier.id} project={project} report={earlier} />
        </section>}
        {!report && <p className="muted"><RiGlassesLine /> {t('尚未试读', 'No readings yet')}</p>}
        <small className="muted">{t('模拟读者的意愿只供改稿参考。', 'Simulated reader reactions are for revision guidance only.')}</small>
      </article>
    </section>
  </>
}
