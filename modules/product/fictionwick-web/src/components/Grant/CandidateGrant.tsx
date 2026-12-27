import { useLanguage } from '../../i18n'
import { Button, Select, Textarea } from '../../boardui'
import { useState } from 'react'
import { RiAlertLine } from '@remixicon/react'
import { useWorkspace } from '../../stores/workspace'
import { roles } from '../../types/billing'
import type { Candidate, Hold, Project, Revision, Span } from '../../types/workspace'
import type { CandidateRequest } from '../../types/review'
import { englishRoutes, modelName } from '../Shell/Billing'

type Action = CandidateRequest['candidate_action']

function CopyGrant({ candidate, hold, branch, submit, disabled }: {
  candidate: Candidate; hold: Hold; branch: Revision; submit: (action: Action) => void; disabled: boolean
}) {
  const { t } = useLanguage()
  const [index, choose] = useState('')
  const [selection, select] = useState<Span>()
  const [instruction, setInstruction] = useState('')
  const ranges = (hold.affected ?? []).flatMap(span => {
    const i = branch.chapters.findIndex(chapter => chapter.id === span.chapter_id)
    if (i < 0 || span.revision_id !== branch.id || span.start < 0 || span.start >= span.end ||
        branch.chapters[i].body.slice(span.start, span.end) !== span.text) return []
    return [{ span, number: i + 1, key: span.chapter_id + ':' + span.start }]
  })
  const review_id = hold.review_id
  if (!review_id || hold.candidate_id !== candidate.id || hold.revision_id !== branch.id || !ranges.length) {
    return <p role="alert">{t('受影响处与本稿无法对应，请重新核对候选。', 'Affected passages could not be matched. Check the draft again.')}</p>
  }
  const range = ranges.find(r => r.key === index)?.span
  const span = selection ?? range
  return <>
    <label>{t('另批改写一处', 'Approve one additional rewrite')}
      <Select value={index} disabled={disabled} onChange={event => {
        choose(event.target.value)
        select(undefined)
        setInstruction('')
      }}>
        <option value="">{t('选择受影响的段落', 'Select an affected passage')}</option>
        {ranges.map(r => <option value={r.key} key={r.key}>
          {t(`第 ${r.number} 章`, `Chapter ${r.number}`)}　[{r.span.start}, {r.span.end})　{r.span.text}
        </option>)}
      </Select>
    </label>
    {range && span && <>
      <label>{t('在段内圈选可缩小范围，未圈选时改整段', 'Select part of the passage to narrow the rewrite, or leave it unselected to rewrite the whole passage.')}
        <Textarea value={range.text} readOnly rows={3} onSelect={event => {
          const { selectionStart: start, selectionEnd: end } = event.currentTarget
          select(start === end ? undefined : { ...range, start: range.start + start,
            end: range.start + end, text: range.text.slice(start, end) })
        }} />
      </label>
      <blockquote className="reading">{t('仅改写', 'Rewrite only')}　<mark>{span.text}</mark></blockquote>
      <label>{t('改写要求', 'Rewrite instructions')}
        <Textarea rows={2} value={instruction} disabled={disabled} onChange={event => setInstruction(event.target.value)} />
      </label>
      <p className="small muted">{t('本机演示预计 5 次调用，不外发、不扣费。只生成候选副本，保留原稿和原候选。重审须另行确认。', 'Local demo · 5 calls expected. No external sharing or charges. A copy is made and both the original manuscript and draft are kept. Re-review needs separate approval.')}</p>
      <div className="row">
        <Button className="primary" disabled={disabled || !instruction.trim() || !span.text.trim()}
          onClick={() => submit({ kind: 'edit_candidate', candidate_id: candidate.id, review_id, span,
            instruction: instruction.trim() })}>{t('确认改写副本', 'Rewrite a copy')}</Button>
        <Button disabled={disabled} onClick={() => { choose(''); select(undefined); setInstruction('') }}>{t('取消', 'Cancel')}</Button>
      </div>
    </>}
  </>
}

export function CandidateGrant({ project, candidate, branch, hold, blocked, submitted }: {
  project: Project; candidate: Candidate; branch: Revision; hold: Hold; blocked: boolean; submitted: () => void
}) {
  const { t } = useLanguage()
  const { busy, run, data: { config_version, models } } = useWorkspace()
  const assessment = hold.assessment
  const prior = project.reports.find(report => report.id === assessment?.prior_review_id)
  const end = branch.chapters.findIndex(c => c.id === prior?.endpoint_id)
  const disabled = blocked || busy || branch.id !== candidate.revision_id || project.revision.id !== candidate.base_id
  async function submit(candidate_action: Action) {
    if (!disabled && await run({ candidate_action, config_version })) submitted()
  }
  const receivers = (['director', 'editor', 'writer', 'critic'] as const).filter(role =>
    role === 'director' || (assessment ? role === 'critic' : hold.review_id && role !== 'critic'))
  return <section className="box stack compact candidateGrant">
    <h3 className="reviewWarning"><RiAlertLine /> {t('暂停采纳', 'Acceptance paused')}　{assessment ? t('评阅待重审', 'Re-review required') :
      hold.review_id ? t('需要局部改写', 'Local rewrite required') : t('本作依据已变化', 'Supporting material changed')}</h3>
    <p className="small muted">{receivers.map(role => {
      const model = models.find(m => m.routes.includes(role))
      return t(roles[role], englishRoutes[role]) + '　' + (model ? modelName(model) : t('未配置', 'Not configured'))
    }).join('　　')}</p>
    {assessment ? <>
      {assessment.mode === 'incomplete' || !prior || end < 0 || assessment.candidate_id !== candidate.id ||
        assessment.revision_id !== branch.id
        ? <p role="alert">{t('原读者配置、反应或阅读范围不完整，请核对后重读工作区。候选仍待复核。', 'Original reader settings, reactions or reading scope are incomplete. Check and reload the workspace. The draft still needs review.')}</p>
        : <>
          <p>{assessment.mode === 'reassess'
            ? t('正文未变，保留原独立反应，只重审受影响的结论。', 'The text is unchanged. Independent reactions are kept and only affected conclusions are reviewed.')
            : t(`正文已变，按原读者配置从头通读至第 ${end + 1} 章，再审稿。`, `The text changed. The original readers will reread from the start through chapter ${end + 1} before review.`)}</p>
          <p className="small">{t(`原报告读至第 ${end + 1} 章`, `Original reading through chapter ${end + 1}`)}　{prior.readers.map(r =>
            r.preference + '（' + r.model_id + '）').join(t('、', ', '))}</p>
          {prior.issues.filter(i => assessment.affected_issue_ids.includes(i.id)).map(i =>
            <p key={i.id}>{t('待重审', 'Review pending')}　{i.kind}　{i.impact}</p>)}
          <p className="small muted">{t(`已用 ${assessment.round} 轮自动修订，本次不再编辑。演示预计 ¥${assessment.estimate}，不外发、不扣费。中断后可从任务记录补齐缺项。`,
            `Automatic revisions used: ${assessment.round}. No further edits in this step. Demo estimate ¥${assessment.estimate}. No external sharing or charges. Resume incomplete steps from task history.`)}</p>
          <div><Button className="primary" disabled={disabled} onClick={() => submit({
            kind: 'refresh_assessment', candidate_id: candidate.id, prior_review_id: assessment.prior_review_id,
            check_id: assessment.check_id,
          })}>{t('按原配置重新审稿', 'Review with original settings')}</Button></div>
        </>}
    </> : hold.review_id || hold.affected
      ? <CopyGrant key={hold.review_id + ':' + config_version} hold={hold} candidate={candidate}
          branch={branch} submit={submit} disabled={disabled} />
      : <>
        <p>{t('总监只核对受影响的内容能否依靠现有正文、已确认的决定和有效依据独立保留。不会改稿或自动采纳。', 'The director checks whether affected passages can stand on the existing text, confirmed decisions and valid evidence alone. Nothing is edited or accepted automatically.')}</p>
        <p className="small muted">{t('本机演示预计 1 次调用，不外发、不扣费。', 'Local demo · 1 call expected. No external sharing or charges.')}</p>
        <div><Button className="primary" disabled={disabled} onClick={() =>
          submit({ kind: 'dependency_review', target_id: candidate.id })}>{t('只复核还能否保留', 'Check whether to keep it')}</Button></div>
      </>}
  </section>
}
