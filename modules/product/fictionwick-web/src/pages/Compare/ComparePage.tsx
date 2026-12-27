import { StoryTerm } from '../../components/Manuscript/StoryTerm'
import { useLanguage } from '../../i18n'
import { Button, StatusChip } from '../../boardui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PassageReading, passageReading } from './PassageReading'
import { RiCheckLine } from '@remixicon/react'
import { CandidateGrant } from '../../components/Grant/CandidateGrant'
import { readWorkspace } from '../../services/workspaces'
import { useWorkspace } from '../../stores/workspace'
import type { Candidate, Project, Revision, Span } from '../../types/workspace'
import { count } from '../../utils/text'
import { explain, notes } from '../../utils/requests'

function CopyCandidate({ body }: { body: string }) {
  const { t } = useLanguage()
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (status !== 'copied') return
    const timer = window.setTimeout(() => setStatus('idle'), 2500)
    return () => window.clearTimeout(timer)
  }, [status])

  async function copy() {
    setStatus('copying')
    try {
      await navigator.clipboard.writeText(body)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  return <>
    <Button type="button" className="accent copyCandidate" onClick={copy} disabled={status === 'copying'} aria-live="polite">
      {status === 'copied' ? <span className="copied"><RiCheckLine aria-hidden /> {t('已复制', 'Copied')}</span> : t('复制候选稿', 'Copy draft')}
    </Button>
    {status === 'failed' && <small role="alert">{t('未能复制，请直接选取文字', 'Could not copy. Select the text instead.')}</small>}
  </>
}

export function ComparePage({ project, candidate, back, blocked, reread, submitted, revise, discuss, pickAlternative }: {
  project: Project; candidate: Candidate; back?: () => void; blocked: boolean; reread: (id: string) => void
  submitted: () => void; revise?: (span: Span) => void; discuss?: (span: Span, candidate: string) => void; pickAlternative?: (id: string) => void
}) {
  const { t } = useLanguage()
  const { save, busy } = useWorkspace()
  const [base] = useState(project.revision)
  const [branch, setBranch] = useState<Revision>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [facts, setFacts] = useState(false)
  const changed = useRef<HTMLElement>(null)
  const { id, revision } = project
  const stale = candidate.base_id !== revision.id
  const hold = project.holds?.find(h => h.target_id === candidate.id && h.reason === 'recheck')
  const issueId = notes(project.id).get('issue.' + candidate.job_id)
  const priorReport = project.reports.find(r => r.revision_id === candidate.base_id &&
    r.issues.some(i => i.id === issueId))
  const original = candidate.parent_candidate_id ? undefined : candidate.span
  const key = candidate.span?.chapter_id ?? candidate.changes[0]?.span?.chapter_id
  const issue = candidate.status === 'needs_revision'
  const pending = candidate.status === 'ready' || issue
  const justAccepted = candidate.status === 'accepted' && candidate.base_id === base.id &&
    revision.parent_id === base.id
  const previous = (justAccepted ? base : revision).chapters.find(c => c.id === key)
  useEffect(() => {
    let active = true
    void readWorkspace(id, candidate.revision_id).then(data => {
      if (active) setBranch(data.project!.revision)
    }).catch(err => { if (active) setError(explain(err)) })
    return () => { active = false }
  }, [id, candidate.revision_id, retry])
  const chapter = branch?.chapters.find(c => c.id === key)
  const index = branch?.chapters.findIndex(c => c.id === key) ?? -1
  const [whole, showWhole] = useState(false)
  const local = useMemo(() => original && previous && chapter && (!stale || justAccepted) && !issue
    ? passageReading(previous.body, chapter.body, original) : undefined,
    [original, previous, chapter, stale, justAccepted, issue])
  const inline = back && local && !whole
  const unchanged = local && local.text === local.original
  const preview = original && previous && local && !whole && !stale && pending && !blocked && !hold && !priorReport
  const alternatives = preview && project.candidates.filter(c => c.base_id === revision.id &&
    c.span?.chapter_id === original.chapter_id && c.span.start === original.start && c.span.end === original.end &&
    c.status === 'ready')
  const observations = branch?.memories.filter(m => m.from_chapter_id === key && m.status !== 'active')
  async function choose(kind: 'accept' | 'reject') {
    if (await save({ kind, candidate_id: candidate.id }) && (kind === 'reject' || !priorReport)) back?.()
  }
  const span = candidate.changes[0]?.span
  const offset = span?.start ?? original?.start ?? 0
  const end = span?.end ?? (original ? offset : chapter?.body.length)
  return <>
    <div className="spread chapterPanel">
      <strong>{original ? t('改稿对照', 'Compare edits') : back ? t('稿件对照', 'Compare drafts') : t('单章候选', 'Chapter draft')}　{t('只读', 'Read-only')}</strong>
      <StatusChip>{issue ? t('待修', 'Needs revision') : candidate.status === 'rejected' ? t('已退回', 'Returned') :
        candidate.status === 'accepted' ? t('已采纳', 'Accepted') : stale ? t('底稿已变化', 'Base draft changed') : hold ? t('暂停采纳', 'Acceptance paused') : t('候选待采纳', 'Pending acceptance')}</StatusChip>
      {back && <Button className="accent" onClick={back}>{t('返回编辑', 'Back to editor')}</Button>}
    </div>
    <section className={'scroll manuscript' + (back ? ' comparison' : '')}>
      {error && <p role="alert">{error}<Button onClick={() => { setError(''); setRetry(n => n + 1) }}>{t('重读候选', 'Reload draft')}</Button></p>}
      {!error && !chapter && <p className="loading">{t('正在读取候选…', 'Loading draft…')}</p>}
      {chapter && <article className="page">
        {!inline && <>
          <small className="muted">{t(`第 ${index + 1} 章`, `Chapter ${index + 1}`)}</small>
          <h1 className="chapterTitle">{chapter.title}</h1>
        </>}
        {original && !inline && <p className="muted small">{t('只改选中的', 'Only the selected ')} {count(original.text)} {t('字。', ' characters change.')}{pending && t('采纳前保留原稿。', 'The original stays until you accept.')}</p>}
        {pending && stale && <p className="note">{t('底稿已变，这份候选仅供对照。请根据现稿重新委托。', 'The base changed. This draft is for comparison only. Request a new version from the current text.')}</p>}
        {blocked && <p className="note">{t('还有未保存的修改，请先核对现稿。', 'Check your unsaved edits first.')}</p>}
        {candidate.edit_span && <p className="note">{t('候选副本　原候选选段「', 'Draft copy · Original passage “')}{candidate.edit_span.text}{t('」', '”')}</p>}
        {candidate.status === 'ready' && !stale && hold && branch && <CandidateGrant project={project}
          candidate={candidate} branch={branch} hold={hold} blocked={blocked} submitted={submitted} />}
        {issue && <div className="note">
          <strong>{candidate.changes.length ? t('本章有冲突，请查看任务记录中的原因。', 'There’s a conflict in this chapter. Check the task history.') :
            t('删除后原段已无可核文字，请在现稿重新圈选。', 'The original passage was deleted. Select the text again in the current draft.')}</strong>
          {candidate.changes.map(c => <p key={c.span?.start}>{c.span?.text}</p>)}
        </div>}
        {inline && original && <PassageReading reading={local} chapters={(justAccepted ? base : revision).chapters}
          after={chapter.body} span={original} />}
        {preview && <div className="passageFollowup">
          {revise && <Button className="accent" disabled={busy} onClick={() => revise(original)}>{t('换一种写法', 'Try another version')}</Button>}
          {discuss && <Button className="accent" disabled={busy} onClick={() => discuss(original, local.text)}>{t('继续讨论', 'Continue discussion')}</Button>}
          {alternatives && alternatives.length > 1 && pickAlternative && <div className="alternativeList" role="group" aria-label={t('切换写法', 'Switch versions')}>
            {alternatives.map((c, i) => <Button key={c.id} aria-pressed={c.id === candidate.id}
              onClick={() => pickAlternative(c.id)}>{t('写法', 'Version')} {i + 1}</Button>)}
          </div>}
        </div>}
        {back && <div className="row">
          {local && <Button className="accent" aria-expanded={whole} onClick={() => showWhole(!whole)}>
            {whole ? t('回到选段', 'Back to passage') : t('整章对照', 'Compare chapter')}</Button>}
          {!!offset && (!local || whole) && <Button className="accent" onClick={() =>
            changed.current?.scrollIntoView({ block: 'center' })}>{issue && span ? t('定位首处冲突', 'First conflict') : original ? t('定位改动', 'Locate edits') : t('定位新增段落', 'New paragraphs')}</Button>}
          <CopyCandidate body={chapter.body} />
        </div>}
        {!inline && (back ? <div className="compareText">
          <div>
            <div className="spread">
              <h3>{justAccepted ? t('改前正文', 'Before') : t('当前正文', 'Current text')}</h3><small className="muted">{count(previous?.body ?? '')} {t('字', 'chars')}</small>
            </div>
            <p className="reading">{original && previous && (!stale || justAccepted)
              ? <>{previous.body.slice(0, original.start)}<mark>{original.text}</mark>{previous.body.slice(original.end)}</>
              : previous?.body || t('本章为空', 'Empty chapter')}</p>
          </div>
          <div>
            <div className="spread">
              <h3>{justAccepted ? t('已采纳', 'Accepted') : t('候选稿', 'Candidate')}　{issue ? t('待修', 'Needs revision') : original ? t('选段改写', 'Rewrite') : offset ? t('续写', 'Continue') : t('起草', 'Draft')}</h3>
              <small className="muted">{count(chapter.body)} {t('字', 'chars')}</small>
            </div>
            <p className="reading">{chapter.body.slice(0, offset)}<mark ref={changed}>
              {chapter.body.slice(offset, end)}</mark>{chapter.body.slice(end)}</p>
          </div>
        </div> : <p className="reading">{chapter.body}</p>)}
        {!!observations?.length && <section className="line">
          <Button className="accent" aria-expanded={facts} onClick={() => setFacts(!facts)}>
            {facts ? t('收起候选依据', 'Hide draft sources') : t('查看候选依据', 'View draft sources')}{t(`（${observations.length}）`, ` (${observations.length})`)}</Button>
          <div className={'reveal' + (facts ? ' open' : '')} inert={!facts}><div>
            {observations.map(m => <section className="line" key={m.id}>
              <b><StoryTerm kind={m.kind} />　{m.holder} {m.claim}</b>
              <p className="small muted">{t('第', 'Chapter')} {index + 1} {t('章起', ' onward')}　{m.status === 'candidate' ? t('仅本候选', 'This draft only') : t('待复核', 'Review needed')}</p>
              {m.evidence.map(ref => <blockquote key={ref.span?.start}>{ref.span?.text}</blockquote>)}
            </section>)}
          </div></div>
        </section>}
      </article>}
    </section>
    <footer className="spread small muted">
      <span>{!back && chapter && count(chapter.body) + t(' 字　', ' chars · ')}
        {inline && original && pending && <span className="pc">{t('只改选中的', 'Only the selected ')} {count(original.text)} {t('字 ·', 'chars ·')} </span>}
        {pending && t('未写入正文', 'Not yet applied')}</span>
      {candidate.status === 'accepted' && priorReport && <>
        <span>{t('已采纳，旧报告仅供对照。', 'Accepted. Old report for comparison only.')}</span>
        <Button className="primary" disabled={busy || blocked || revision.parent_id !== priorReport.revision_id}
          onClick={() => reread(priorReport.id)}>{t('从头复读', 'Reread from start')}</Button>
      </>}
      {pending && <div className="row">
        <Button onClick={() => choose('reject')} disabled={busy}>{back ? t('拒绝并保留原稿', 'Reject and keep original') : t('退回讨论', 'Return to chat')}</Button>
        {!issue && !stale && !unchanged && <Button className="primary" disabled={blocked || !chapter || busy || !!hold}
          onClick={() => choose('accept')}>{original ? t('采纳此稿', 'Accept draft') : t('采纳本章', 'Accept chapter')}</Button>}
      </div>}
    </footer>
  </>
}
