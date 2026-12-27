import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import { useState } from 'react'
import type { Draft } from '../../hooks/useDraft'
import { useWorkspace } from '../../stores/workspace'
import type { Project } from '../../types/workspace'
import { netTarget } from '../../utils/text'

export function ChapterGrant({ project, draft, start, initial, reset }: {
  project: Project; draft: Draft; start: () => void; initial: boolean; reset: () => void
}) {
  const { t } = useLanguage()
  const { busy, run } = useWorkspace()
  const [asking, setAsking] = useState(initial)
  const [delegate, setDelegate] = useState(false)
  const plan = project.plans.find(p => p.confirmed)
  if (!plan) return null
  const { chapters } = project.revision
  const chapter = draft.saved
  const number = chapters.findIndex(c => c.id === chapter.id) + 1
  const next = !!chapter.body.trim()
  const chosen = plan.style_ids.map(id => plan.styles.find(s => s.id === id)?.name).join(t('、', ', '))
  const delegated = delegate || (!chosen && !plan.custom_style)
  const previous = [...project.candidates].reverse().find(c =>
    !c.span && c.status === 'rejected' && c.base_id === project.revision.id &&
    c.changes.some(ref => ref.span?.chapter_id === chapter.id))
  const blocked = busy || draft.dirty || draft.conflict
  const method = next ? 'continue' : 'draft'
  const label = next ? '续写' : '起草'
  const reason = '文风你定，只' + label + '第 ' + number + ' 章'
  async function dispatch() {
    const ok = await run({
      method, chapter_id: chapter.id, redo_of: previous?.job_id,
      delegate: delegated && plan ? { plan_id: plan.id, reason } : undefined,
    })
    if (ok) {
      setAsking(false)
      start()
    }
  }
  return <section className="box inlineStage grant">
    <div className="spread">
      <h3>{t(`第 ${number} 章`, `Chapter ${number}`)}　{chapter.title}</h3>
      <small className="muted">{t('参考净增', 'Suggested addition')} {netTarget(project.goal, chapters, chapter.id, plan.outline.length)} {t('字', 'characters')}</small>
    </div>
    <p>{chosen || plan.custom_style ? [chosen, plan.custom_style].filter(Boolean).join('　') : t('尚未选择文风', 'No style selected')}</p>
    {draft.dirty && <p className="warning">{t('请先保存本章。', 'Save this chapter first.')}</p>}
    {!asking ? <div className="row">
      {(chosen || plan.custom_style) && <Button className="primary" disabled={blocked} onClick={() => {
        setDelegate(false); setAsking(true)
      }}>{previous ? t('重做本章', 'Redo this chapter') : t(label + '本章', next ? 'Continue chapter' : 'Draft chapter')}</Button>}
      <Button className="secondary" disabled={blocked} onClick={() => {
        setDelegate(true); setAsking(true)
      }}>{t('文风你定，只' + label + '本章', `Choose the style and ${method} this chapter only`)}</Button>
    </div> : <>
      <p>{t(delegated ? reason : '沿用确认的文风，仅' + label + '本章',
        `${delegated ? 'Choose the style' : 'Use your approved style'} and ${method} this chapter only`)}{t('。先交只读候选，采纳后才写入正文。', '. A read-only draft will be added to your manuscript only after you accept it.')}</p>
      <p className="muted small">{t('本机演示，使用本章、前文与有效约定。不会外发或扣费。关页继续，需主动暂停或结束。', 'This local demo uses this chapter, previous text and active decisions. No external sharing or charges. It continues after you close this page until you pause or stop it.')}</p>
      <div className="row">
        <Button className="primary" disabled={blocked} onClick={dispatch}>{t('确认' + label, next ? 'Confirm continuation' : 'Confirm draft')}</Button>
        <Button disabled={busy} onClick={() => { setAsking(false); reset() }}>{t('取消', 'Cancel')}</Button>
      </div>
    </>}
  </section>
}
