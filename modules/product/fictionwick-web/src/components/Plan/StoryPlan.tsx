import { useLanguage } from '../../i18n'
import { Button, Input, Select, Textarea, StatusChip } from '../../boardui'
import { firstPaid } from '../../pages/Feedback/metrics'
import { MarketSuggestions } from './MarketSuggestions'
import { MethodPicker } from '../Methods/MethodPicker'
import { FillGrant } from '../Grant/FillGrant'
import { useTools } from '../../router/useTools'
import { useState } from 'react'
import { RiCheckboxCircleLine, RiAddCircleLine } from '@remixicon/react'
import { useWorkspace } from '../../stores/workspace'
import type { Plan, Project } from '../../types/workspace'
import { lengthOf, netTarget } from '../../utils/text'

export function PlanOutline({ plan, goal }: { plan: Plan; goal: number }) {
  const { t } = useLanguage()
  const [all, setAll] = useState(false)
  const pay = plan.paywall
  return <>
    <p className="muted">{t('构思建议　目标', 'Suggested target')} {goal.toLocaleString(t('zh-CN', 'en'))} {t('字', 'chars')}　{pay.mode === 'free' ? t('全篇免费', 'Free')
      : pay.first_paid ? t(`第 ${pay.first_paid} 章开始收费`, `Paid from Chapter ${pay.first_paid}`) : t('按免费末章划分', 'After the last free chapter')}</p>
    <div className="planPeople">
      {plan.characters.map((name, i) => <p key={i}>{name}</p>)}
      <p>{plan.conflict}</p>
    </div>
    <div className="planBeats">
      <p><b>{t('关键选择', 'Key decisions')}　</b>{plan.choices.join('　')}</p>
      <p><b>{t('情绪起伏', 'Emotional arc')}　</b>{plan.emotion.join(' → ')}</p>
      <p><b>{t('铺垫', 'Setup')}　</b>{plan.foreshadowing.join('　')}</p>
    </div>
    <section>
      <div className="spread">
        <h2>{t('章节走向', 'Chapter outline')}</h2>
        <Button aria-expanded={all} className="accent" onClick={() => setAll(!all)}>
          {all ? t('收起目录', 'Collapse') : t('查看全部', 'Show all')}
        </Button>
      </div>
      {plan.outline.map((part, i) => <div key={i} className={'reveal' + (!i || all ? ' open' : '')}>
        <div><div className="line">
          <h3>{i + 1}　{part.title}</h3>
          <p>{part.goal}</p><p className="muted">{part.turn} {part.bridge}</p>
        </div></div>
      </div>)}
      <p className="note"><b>{t('结局', 'Ending')}　</b>{plan.ending}</p>
      {pay.promise && <p>{pay.promise}　{pay.payoff}</p>}
    </section>
  </>
}

export function StoryPlan({ plan, project, chapterId, close, start, blocked, readonly = false }: {
  plan: Plan; project: Project; chapterId: string; close: () => void; start: () => void; blocked: boolean; readonly?: boolean
}) {
  const { t } = useLanguage()
  const { busy, save } = useWorkspace()
  const { visit } = useTools()
  const [selected, setSelected] = useState(plan.style_ids)
  const [custom, setCustom] = useState(plan.custom_style ?? '')
  const [editingStyle, setEditingStyle] = useState(false)
  function toggle(id: string) {
    setSelected(old => old.includes(id) ? old.filter(s => s !== id) : [...old, id])
  }
  const currentPaid = firstPaid(project.revision.paywall, project.revision)
  const savedConflict = orderConflict(project, currentPaid ?? NaN)
  return <section className="box stack inlineStage">
    <div className="spread">
      <h1>{t('故事构思', 'Story outline')}</h1>
      <StatusChip>{plan.stale ? t('待复核', 'Needs review') : readonly ? t('本次整篇委托', 'Delegated story') : plan.confirmed ? t('已确认', 'Approved') : t('待确认', 'Pending')}</StatusChip>
      <Button className="accent" onClick={close}>{t('收起详情', 'Hide details')}</Button>
    </div>
    {plan.stale && <p className="warning">{t('依据已停用，请重新整理构思后再确认。', 'A source is unavailable. Refresh the outline before confirming it.')}</p>}
    {!readonly && savedConflict && <p role="alert" className="warning">
      {t('收费分界与「', 'The paywall conflicts with “')}{savedConflict}{t('」冲突。', '”. ')}{currentPaid === 0 ? t('当前全篇免费', 'All chapters are free') :
        currentPaid && currentPaid <= project.revision.chapters.length ? t(`现为第 ${currentPaid} 章起收费`, `Paid from Chapter ${currentPaid}`) : t('当前目录无对应收费章', 'No matching paid chapter')}{t('。请在下方调整分界，或到项目记忆核对约定。原约定保持不变。', '. Adjust the paywall below or check story memory. Existing decisions are unchanged.')}
    </p>}
    <MethodPicker />
    {!readonly && <MarketSuggestions project={project} plan={plan.id} />}
    {project.research.some(r => r.target_id === plan.id) && <div>
      <Button className="accent" onClick={() => visit('sources')}>{t('核对手法取舍与出处', 'Review techniques and sources')}</Button>
    </div>}
    <PlanOutline plan={plan} goal={project.goal} />
    <h2>{t('同一场景，', 'One scene, ')}{plan.styles.length === 2 ? t('两', 'two') : t('三', 'three')}{t('种写法', ' styles')}</h2>
    {readonly ? <p className="muted">{t('仅供核对，原稿保留至确认整篇。', 'Preview only. The original stays until you approve the full story.')}</p> :
      <small className="muted">{t('点选一种，或选多种融合。再次点击可取消。', 'Pick one style or combine several. Click again to deselect.')}</small>}
    <div className="stack" role="group" aria-label={t('试写文风', 'Style samples')}>
    {plan.styles.map(style => readonly ? <section key={style.id} className="box">
      <b>{style.name}</b><p className="reading">{style.sample}</p><p className="muted">{style.reason}</p>
    </section> : <Button key={style.id} aria-pressed={selected.includes(style.id)}
      className="box styleChoice" disabled={busy || plan.stale} onClick={() => toggle(style.id)}>
      <span className="spread"><b>{style.name}</b>
        {selected.includes(style.id) ? <span className="saved">{t('已选', 'Selected')} <RiCheckboxCircleLine /></span> : <RiAddCircleLine />}
      </span>
      <span className="reading">{style.sample}</span>
      <span className="muted">{style.reason}</span>
    </Button>)}
    </div>
    {!readonly && <><div>
      <Button type="button" className="accent" aria-expanded={editingStyle} onClick={() => setEditingStyle(!editingStyle)}>
        {editingStyle ? t('收起自改文风', 'Hide custom style') : t('自改文风（可选）', 'Custom style (optional)')}
      </Button>
      {editingStyle ? <Textarea aria-label={t('自改文风', 'Custom style')} rows={2} value={custom}
        onChange={e => setCustom(e.target.value)} placeholder={t('写下想保留的视角、语气或节奏…', 'Describe the point of view, tone or pace…')} />
        : custom.trim() && <p className="muted">{custom}</p>}
    </div>
    <div className="spread">
      <small className="muted">{selected.length > 1 ? t('融合 ', 'Blend ') + selected.length + t(' 种写法', ' styles')
        : selected.length ? t('已选一种写法', 'One style selected') : custom.trim() ? t('按自改文风', 'Custom style') : t('只确认构思，文风待选', 'Approve outline now, choose a style later')}</small>
      <Button className="primary" disabled={busy || plan.stale} onClick={async () => {
        if (await save({ kind: 'approve_plan', plan_id: plan.id, style_ids: selected,
          custom_style: custom.trim() ? custom : undefined })) close()
      }}>{t('确认构思', 'Approve outline')}{(selected.length || custom.trim()) ? t('与文风', ' and style') : ''}</Button>
    </div></>}
    {plan.recommendations.map(r => <p className="note" key={r.job_id}>
      <strong>{t('总监代选', 'Director’s choice')}　{plan.styles.find(s => s.id === r.style_id)?.name}</strong>　{r.reason}
    </p>)}
    {!readonly && plan.confirmed && !plan.stale && <FillGrant key={project.revision.id} project={project}
      start={start} blocked={blocked}
      styleSaved={!!(plan.style_ids.length || plan.custom_style) &&
        selected.join() === plan.style_ids.join() && custom === (plan.custom_style ?? '')} />}
    {!readonly && <PlanSettings key={project.id} plan={plan} project={project} chapterId={chapterId} />}
  </section>
}


function orderConflict(project: Project, paid: number) {
  for (const d of project.decisions) {
    if (!d.active || d.scope !== 'project') continue
    for (const match of d.content.matchAll(/第\s*(\d+|[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])\s*章\s*(?:起?开始|起)?(?:收费|付费)/gu)) {
      const digits = '零一二三四五六七八九'
      const [high, low] = match[1].split('十')
      const expected = Number(match[1]) || (low === undefined ? digits.indexOf(high)
        : 10 * digits.indexOf(high || '一') + digits.indexOf(low || '零'))
      if (expected !== paid) return d.content
    }
  }
}

// Refresh a changed setting without replacing the controls or discarding edits
// to other fields when the manuscript revision changes.
function useSetting(saved: string) {
  const [previous, remember] = useState(saved)
  const [value, edit] = useState(saved)
  if (previous !== saved) {
    remember(saved)
    edit(saved)
  }
  return [value, edit] as const
}

function PlanSettings({ plan, project, chapterId }: { plan: Plan; project: Project; chapterId: string }) {
  const { t } = useLanguage()
  const { busy, save } = useWorkspace()
  const { chapters, paywall } = project.revision
  const [goal, setGoal] = useSetting(String(project.goal))
  const [platform, setPlatform] = useSetting(project.platform ?? '')
  const [genre, setGenre] = useSetting(project.genre ?? '')
  const [choice, setChoice] = useSetting(paywall.mode === 'free' ? 'free'
    : paywall.mode === 'fixed_order' ? String(paywall.first_paid) : 'after-' + paywall.free_end_id)
  const [promise, setPromise] = useSetting(paywall.promise ?? '')
  const [payoff, setPayoff] = useSetting(paywall.payoff ?? '')
  const follow = choice.startsWith('after-')
  const paid = follow ? chapters.findIndex(c => c.id === choice.slice(6)) + 2 : Number(choice)
  const conflict = orderConflict(project, paid)
  const fixed = choice !== 'free' && !follow
  const before = chapters[paid - 2]
  const after = chapters[paid - 1]
  const wall: Plan['paywall'] = choice === 'free' ? { mode: 'free' } : {
    ...(fixed ? { mode: 'fixed_order', first_paid: paid } : { mode: 'follow_chapter', free_end_id: choice.slice(6) }),
    promise: promise.trim() || undefined, payoff: payoff.trim() || undefined, event_id: paywall.event_id,
  }
  const validGoal = Number.isSafeInteger(Number(goal)) && Number(goal) > 0
  function lines(text?: string) { return text?.split(/\r\n?|\n/).filter(line => line.trim()) }
  return <section className="stack planSettings">
    <h2>{t('篇幅与收费位置', 'Length and paywall')}</h2>
    <label>{t('目标篇幅（字）', 'Target length (characters)')}
      <Input type="number" id="goal" aria-label={t('目标篇幅', 'Target length')} min="1" value={goal}
        onChange={e => setGoal(e.target.value)} />
    </label>
    <small className="muted">{t('累计正文', 'Current text')} {lengthOf(chapters)} {t('字，含标点，不含空白及标题。', 'characters including punctuation, excluding spaces and headings.')}
      {validGoal && <>{t('本章参考净增', 'Suggested addition for this chapter')} {netTarget(Number(goal), chapters, chapterId, plan.outline.length)} {t('字。', 'characters.')}</>}</small>
    <label>{t('发布平台（选填）', 'Platform (optional)')}<Input value={platform} onChange={e => setPlatform(e.target.value)} /></label>
    <label>{t('题材（选填）', 'Genre (optional)')}<Input value={genre} onChange={e => setGenre(e.target.value)} /></label>
    <small className="muted">{t('保存后按平台、题材和收费位置核对复盘建议。涉及投流的建议另看本作已登记的投流条件。', 'Saved insights are matched by platform, genre and paywall. Paid promotion also uses this story’s campaign details.')}</small>
    <label>{t('从哪章开始收费', 'First paid chapter')}
      <Select value={choice} onChange={e => setChoice(e.target.value)}>
        {choice !== 'free' && (!after || (follow && !before)) &&
          <option value={choice} disabled>{t('原分界与目录冲突', 'No matching chapter')}</option>}
        <option value="free">{t('全篇免费', 'Free')}</option>
        <optgroup label={t('指定章号，按新目录重算', 'By chapter number, following the current order')}>
          {chapters.map((c, i) => <option key={c.id} value={i + 1}>{t(`第 ${i + 1} 章`, `Chapter ${i + 1}`)}　{c.title}</option>)}
        </optgroup>
        <optgroup label={t('跟随免费末章', 'After a specific free chapter')}>
          {chapters.slice(0, -1).map((c, i) => <option key={c.id} value={'after-' + c.id}>
            {t('跟随第', 'After Chapter')} {i + 1} {t('章「', ' “')}{c.title}{t('」之后', '”')}</option>)}
        </optgroup>
      </Select>
    </label>
    {conflict && <p className="warning" role="alert">
      {t('与作者约定「', 'Conflict with “')}{conflict}{t('」冲突。当前', '”. Currently ')}{choice === 'free' ? t('全篇免费', 'Free') : t(`第 ${paid} 章起收费`, `paid from Chapter ${paid}`)}{t('，请调整分界或到项目记忆核对约定。原约定保持不变。', '. Adjust the paywall or review story memory. Your decisions are unchanged.')}
    </p>}
    {choice !== 'free' && <>
      {(!after || (follow && !before)) ? <p className="warning">{t('分界与当前目录冲突，请重新选择。', 'Choose a valid chapter in the current order.')}</p> : <>
        {before && <section><b>{t(`第 ${paid - 1} 章末留下什么？`, `What does Chapter ${paid - 1} leave unresolved?`)}</b>
          <p className="reading">{lines(before.body)?.at(-1) || t('免费末章尚无正文', 'The last free chapter is empty.')}</p></section>}
        <section><b>{t(`第 ${paid} 章如何承接？`, `How does Chapter ${paid} pick up the story?`)}</b>
          <p className="reading">{lines(after.body)?.[0] || t('首个收费章尚无正文', 'The first paid chapter is empty.')}</p></section>
      </>}
      <label>{t('留给读者的悬念', 'Cliffhanger')}<Input value={promise} onChange={e => setPromise(e.target.value)} /></label>
      <label>{t('兑现位置和内容', 'Where and how it pays off')}<Input value={payoff} onChange={e => setPayoff(e.target.value)} /></label>
      {chapters.slice(paid - 1).map((c, i) => c.body.trim() && <div key={c.id}>
        <b>{t(`第 ${paid + i} 章`, `Chapter ${paid + i}`)}　{c.title}</b>
        <p className="reading">{c.body}</p>
      </div>)}
    </>}
    <Button className="secondary" disabled={busy || !validGoal || (choice !== 'free' && (!after || (follow && !before)))}
      onClick={() => save({ kind: 'settings', goal: Number(goal), paywall: wall,
        ...(platform.trim() !== (project.platform ?? '') && { platform: platform.trim() }),
        ...(genre.trim() !== (project.genre ?? '') && { genre: genre.trim() }),
      })}>{t('保存设置', 'Save settings')}</Button>
  </section>
}
