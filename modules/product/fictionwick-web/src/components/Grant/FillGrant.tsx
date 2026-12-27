import { useLanguage } from '../../i18n'
import { Button, Input, Select } from '../../boardui'
import { scoped } from '../../stores/access'
import { useLayoutEffect, useRef, useState } from 'react'
import { useCalls } from '../../hooks/useCalls'
import { useWorkspace } from '../../stores/workspace'
import type { FillRequest } from '../../types/jobs'
import type { Project } from '../../types/workspace'
import { roles } from '../../types/billing'
import { netTarget } from '../../utils/text'
import { available, englishRoutes, modelName, ModelStatus, ReadError } from '../Shell/Billing'

export function LiveFill({ ids, resume = false, disabled, authorize }: {
  ids: string[]; resume?: boolean; disabled: boolean; authorize: (live: FillRequest['live']) => void
}) {
  const { t } = useLanguage()
  const { data: { project, config_version, models } } = useWorkspace()
  const { data: ledger, error, reload } = useCalls()
  const [cap, setCap] = useState('')
  const [confirmed, confirm] = useState(false)
  if (!project) return null
  const { chapters } = project.revision
  const lastWritten = chapters.findLastIndex(c => c.body.trim())
  const bridge = ids.some(id => chapters.findIndex(c => c.id === id) < lastWritten)
  const required = (['director', 'planner', 'writer'] as const)
    .filter(role => role !== 'planner' || bridge)
    .map(role => ({ role, model: models.find(m => m.routes.includes(role)) }))
  const ready = required.every(({ model }) => model?.configured && model.priced)
  const valid = /^\d+(\.\d{1,9})?$/.test(cap) && Number(cap) > 0 && Number.isFinite(Number(cap))
  return <section className="stack compact">
    {required.map(({ role, model }) => <div key={role}>
      {t(roles[role], englishRoutes[role])}　{model ? <>{modelName(model)}　<ModelStatus model={model} /></> : t('未配置', 'Not configured')}
      {model?.price && <p className="muted small">{t('每百万 token 输入', 'Per 1M tokens · input')} {model.price.input}{t('、', ', ')}
        {t('输出', 'output')} {model.price.output} {model.price.currency}</p>}
    </div>)}
    {error ? <ReadError error={error} retry={reload} /> : ledger &&
      <p className="small muted">{t('本月共用额度', 'Monthly budget')} ¥{ledger.monthly_cny}{t('，可用', ', available')} ¥{available(ledger)}{t('。每步按该路价格先预留。', '. Funds are reserved before each step at the applicable rate.')}</p>}
    <label>{resume ? t('重新输入原单项上限（元）', 'Re-enter the original task limit (CNY)') : t('本次委托费用上限（元）', 'Task limit (CNY)')}
      <Input inputMode="decimal" value={cap} onChange={e => { setCap(e.target.value); confirm(false) }} />
    </label>
    <label className="fillChoice"><Input type="checkbox" checked={confirmed}
      disabled={!valid || disabled || !ready || !ledger} onChange={e => confirm(e.target.checked)} />
      <span>{t('允许向以上模型发送构思、相关前后文与决定，并在上限内计费。关页继续，未完成的步骤可能再次收费。', 'Allow the models above to receive the outline, surrounding text and decisions, and bill up to this limit. Work continues after closing the page. Unfinished steps may incur repeat charges.')}</span>
    </label>
    <Button className="primary" disabled={!confirmed || !valid || disabled || !ready || !ledger}
      onClick={() => authorize({ config_version, cap_cny: cap })}>
      {resume ? t('确认继续并计费', 'Resume and approve charges') : t('确认授权补章并计费', 'Fill chapters and approve charges')}
    </Button>
  </section>
}

export function FillGrant({ project, start, blocked, styleSaved }: {
  project: Project; start: () => void; blocked: boolean; styleSaved: boolean
}) {
  const { t } = useLanguage()
  const { busy, run, openBatch, data: { active_job_id, config_version } } = useWorkspace()
  const [expanded, show] = useState(false)
  const [keys, select] = useState<string[]>([])
  const [live, setLive] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const chapters = project.revision.chapters
  const plan = project.plans.find(p => p.confirmed)!
  const empty = chapters.flatMap((c, index) => c.body.trim() ? [] : [{ ...c, number: index + 1 }])
  const ids = empty.filter(c => keys.includes(c.id)).map(c => c.id)
  const all = !!ids.length && ids.length === empty.length
  const disabled = !ids.length || busy || blocked || !styleSaved
  useLayoutEffect(() => {
    if (expanded) panel.current?.scrollIntoView({ block: 'start' })
  }, [expanded])
  async function submit(live?: FillRequest['live']) {
    if (await run({ live, fill_selection: { kind: all ? 'all' : 'selected', chapter_ids: ids } })) start()
  }
  return <section className="fillGrant stack" ref={panel}>
    <Button className="secondary" aria-expanded={expanded} onClick={() => {
      show(!expanded); select([]); setLive(false)
    }}>{expanded ? t('收起补章设置', 'Hide chapter options') : t('只补指定空章', 'Fill selected chapters only')}</Button>
    {expanded && (active_job_id ? <>
      <p>{t('这部作品还有未结束的委托，请先核对进度。', 'This story already has an open task. Check its status first.')}</p>
      <Button onClick={async () => { await openBatch(); start() }}>{t('返回原任务', 'Return to task')}</Button>
    </> : !empty.length ? <p>{t('当前没有空章，可以从正文上方新增章节。', 'No empty chapters. Add one above the manuscript.')}</p> : <>
      <div className="spread"><h3>{t('只补指定空章', 'Fill selected chapters only')}</h3>
        <Button className="accent" onClick={() => select(all ? [] : empty.map(c => c.id))}>
          {all ? t('取消全选', 'Deselect all') : t('全选空章', 'Select all empty chapters')}
        </Button>
      </div>
      <div>{empty.map(c => <label key={c.id} className="fillChoice">
        <Input type="checkbox" value={c.id} checked={ids.includes(c.id)} disabled={busy}
          onChange={e => select(e.target.checked ? [...ids, c.id] : ids.filter(k => k !== c.id))} />
        <span>{t(`第 ${c.number} 章`, `Chapter ${c.number}`)}　{c.title}<small className="muted">{c.id}</small>
          <small className="muted">{t('参考净增', 'Suggested addition')} {netTarget(project.goal, chapters, c.id, plan.outline.length)} {t('字', 'characters')}</small>
        </span>
      </label>)}</div>
      <p className="note"><b>{t(all ? '已选全部' : '已选', all ? 'All selected' : 'Selected')} {ids.length} {t('章', ids.length === 1 ? 'chapter' : 'chapters')}</b>　{t('每章通过后直接写入正文，保留旧版。已有正文不会被覆盖。', 'Each chapter is added to the manuscript when it passes review. Previous versions and existing text are preserved.')}</p>
      {blocked && <p className="warning">{t('请先核对未保存的稿件。', 'Check unsaved changes first.')}</p>}
      {!styleSaved && <p className="warning">{t('请先确认本次文风。', 'Confirm the style first.')}</p>}
      <small className="muted">{t('关页后委托仍会继续，需主动暂停或结束。', 'Work continues after closing the page until you pause or stop it. ')}{!scoped && t('真实调用按步计费。', 'Live calls are billed per step.')}</small>
      <label>{t('运行模式', 'Mode')}<Select value={live ? 'live' : 'demo'} disabled={busy} onChange={e => setLive(e.target.value === 'live')}>
        <option value="demo">{t('本机演示 · 不外发，不扣费', 'Local demo · private and free')}</option>
        {!scoped && <option value="live">{t('真实调用 · 须另行授权费用', 'Live calls · approve charges separately')}</option>}
      </Select></label>
      {live ? <LiveFill key={config_version + ids.join()} ids={ids} disabled={disabled} authorize={submit} />
        : <Button className="primary" disabled={disabled} onClick={() => submit()}>{t('确认演示补章', 'Fill chapters in demo')}</Button>}
    </>)}
  </section>
}
