import { useLanguage } from '../../i18n'
import { usePreferences } from '../../pages/Profile/preferences'
import { storyGoal } from '../../stores/writingDefaults'
import { Button, Input, Select } from '../../boardui'
import { scoped } from '../../stores/access'
import { useLayoutEffect, useRef, useState } from 'react'
import { useCalls } from '../../hooks/useCalls'
import { useWorkspace } from '../../stores/workspace'
import { roles } from '../../types/billing'
import { duplicatePerspective } from '../../types/review'
import type { FillRequest } from '../../types/jobs'
import { emptyCommissionBook, matchesCommission } from '../../types/liveCommission'
import { CommissionConsent, CommissionLink, useCommissionWatch } from './CommissionConsent'
import { available, englishRoutes, modelName, ModelStatus, ReadError } from '../Shell/Billing'

type Submit = (methods: boolean, live?: FillRequest['live']) => void

export function FullConfirmation({ disabled, live, methods: initial, submit, resume = false }: {
  disabled: boolean; live: boolean; methods: boolean; submit: Submit; resume?: boolean
}) {
  const { t } = useLanguage()
  const { data: { models, config_version, project, reader_options = [] } } = useWorkspace()
  const { data: ledger, error, reload } = useCalls()
  const [cap, setCap] = useState('')
  const [confirmed, confirm] = useState(false)
  const [methods, choose] = useState(initial)
  const readers = models.flatMap(model => model.readers.map(r => ({
    label: r.preference + '（' + r.id + '）', model,
  })))
  const routes = (['director', 'planner', 'writer', 'critic', 'editor', 'research'] as const)
    .filter(role => role !== 'research' || methods)
    .map(role => ({ label: t(roles[role], englishRoutes[role]), model: models.find(m => m.routes.includes(role)) }))
  const required = [...routes, ...readers]
  const validReaders = scoped ? reader_options.length >= 2 && !duplicatePerspective(reader_options) : readers.length >= 2
  const ready = validReaders && required.every(r => r.model && (!live || (r.model.configured && r.model.priced)))
  const valid = /^\d+(\.\d{1,9})?$/.test(cap) && Number(cap) > 0 && Number.isFinite(Number(cap))
  return <div className="stack compact">
    <p className="small">{t('独立试读', 'Independent readers')}　{scoped ? reader_options.map(r => r.preference + '（' + r.model_id + '）').join(t('、', ', '))
      : readers.map(r => r.label + ' · ' + modelName(r.model)).join(t('、', ', '))}</p>
    {!validReaders && <p className="warning">{t('至少需要两个独立读者视角，同一模型请配置不同偏好。', 'Set up at least two independent readers. If using the same model, choose different preferences.')}</p>}
    {!!(resume || project?.names?.length || project?.cards.some(c => c.enabled)) && <label className="fillChoice">
      <Input type="checkbox" checked={methods} onChange={e => { choose(e.target.checked); confirm(false) }} />
      {t('使用已关联的抽象手法。研究补查仍需单独的片段许可。', 'Use linked abstract techniques. Looking up excerpts still requires separate permission.')}
    </label>}
    {live && <>
      {required.map(({ label, model }) => <div key={label}>
        {label}　{model ? <>{modelName(model)}　<ModelStatus model={model} /></> : t('未配置', 'Not configured')}
        {model?.price && <p className="muted small">{t('每百万 token 输入', 'Per 1M tokens · input')} {model.price.input}{t('、', ', ')}
          {t('输出', 'output')} {model.price.output} {model.price.currency}</p>}
      </div>)}
      {error ? <ReadError error={error} retry={reload} /> : ledger &&
        <p className="small muted">{t('本月共用额度', 'Monthly budget')} ¥{ledger.monthly_cny}{t('，可用', ', available')} ¥{available(ledger)}{t('。每步先预留费用。', '. Funds are reserved before each step.')}</p>}
      <label>{resume ? t('重新输入原单项上限（元）', 'Re-enter the original task limit (CNY)') : t('本次整篇费用上限（元）', 'Full draft limit (CNY)')}
        <Input inputMode="decimal" value={cap} onChange={e => { setCap(e.target.value); confirm(false) }} />
      </label>
      <label className="fillChoice"><Input type="checkbox" checked={confirmed}
        disabled={!valid || disabled || !ready || !ledger} onChange={e => confirm(e.target.checked)} />
        <span>{t(`允许向所列模型发送本作对话、构思、作者决定、相关正文和读者反应${methods ? '及勾选的手法' : ''}，按上限计费。关页后继续，未完成步骤可能再次收费。`,
          `Allow the listed models to receive this work’s chat, outline, author decisions, relevant text and reader reactions${methods ? ', plus selected techniques' : ''}. Charges are capped at the limit above. Work continues after closing the page. Unfinished steps may incur repeat charges.`)}</span>
      </label>
    </>}
    <Button className="primary" disabled={disabled || !ready || (live && (!valid || !confirmed || !ledger))}
      onClick={() => submit(methods, live ? { config_version, cap_cny: cap } : undefined)}>
      {resume ? t('确认继续', 'Resume') : t('确认全权委托', 'Delegate full draft')}{live ? t('并计费', ' and approve charges') : t(' · 演示', ' · Demo')}
    </Button>
  </div>
}

export function FullGrant({ blocked, hasHistory, started, close }: {
  blocked: boolean; hasHistory: boolean; started: () => void; close: () => void
}) {
  const { t } = useLanguage()
  const { data: { project, config_version, active_job_id, version }, run, busy, openBatch, draft, inspirations, commission } = useWorkspace()
  const info = commission?.info
  const available = info?.state === 'available'
  const input = draft.trim()
  const history = project && (hasHistory || !emptyCommissionBook(project, input))
  const conflict = available && !matchesCommission(input)
  const hasSkills = inspirations.references.some(item => item.skill)
  const { prefs } = usePreferences()
  const goal = project?.goal ?? storyGoal(draft, prefs.writingLength)
  const [live, setLive] = useState(false)
  useCommissionWatch(live)
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    panel.current?.scrollIntoView({ block: 'nearest' })
  }, [live])
  const retry = project?.candidates.findLast(c => c.status === 'rejected' &&
    project.reports.some(r => r.revision_id === c.revision_id))
  return <section className="fullGrant">
    <Button className="accent" aria-expanded="true" disabled={busy} onClick={close}>{t('收起委托范围', 'Hide task scope')}</Button>
    <div ref={panel} className="grantInfo scroll stack compact inlineStage">
      {project && active_job_id ? <>
        <p>{t('这部作品还有未结束的委托，请先查看原任务。', 'This story already has an open task. Review it first.')}</p>
        <Button onClick={() => openBatch()}>{t('查看原任务', 'View task')}</Button>
      </> : <>
        <h3>{t('从构思到整篇候选', 'From outline to full draft')}</h3>
        {!(live && commission) && <>
        {goal && <p>{t('目标字数', 'Target length')} · {goal.toLocaleString('en-US')} {t('字', 'chars')}</p>}
        <p>{t('总监组织构思、试写、逐章起草、独立试读和审稿。有依据时整篇最多修订两轮，每轮从头独立复读，交回较好的已核稿。原稿保留，交稿后由你一次确认。', 'The director coordinates the outline, style samples, chapter drafts, independent readings and review. Up to two evidence-based revision rounds each include a fresh reading from the start. You receive the stronger reviewed draft for one final approval. Your original is preserved.')}</p>
        <p>{t('旧章仅作有据局改，累计到三分之一先停下对照。计划外增章另批，起草纠错最多一次。', 'Existing chapters allow only justified local edits. Work pauses for comparison when changes reach a third of a chapter. Extra chapters need separate approval. Drafting allows one correction.')}</p>
        <p className="muted small">{t('关页后继续运行。演示费用为零，', 'Work continues after closing the page. Demo runs are free. ')}{!scoped && t('真实调用按步计费，', 'Live calls are billed per step. ')}{t('需要主动暂停或结束。', 'Pause or stop the task to end processing.')}</p>
        </>}
        {blocked && <p className="warning">{t('请先核对未保存的正文。', 'Check unsaved manuscript changes first.')}</p>}
        <label>{t('运行模式', 'Mode')}<Select disabled={busy} value={live ? 'live' : 'demo'} onChange={e => setLive(e.target.value === 'live')}>
          <option value="demo">{t('本机演示 · 不外发，不扣费', 'Local demo · private and free')}</option>
          {(!scoped || available || live) && <option value="live" disabled={hasSkills || scoped && (!available || !!history || conflict)}>{t('真实调用 · 另行确认费用', 'Live calls · approve charges separately')}</option>}
        </Select></label>
        {commission && !info && !commission.error && <p role="status">{t('正在查询委托资格…', 'Checking eligibility…')}</p>}
        {commission && (commission.error || info?.state === 'blocked' || live && info?.state === 'demo') && <p role="alert">
          {commission.error || info?.reason || t('真实委托暂不可用。', 'Live commissioning is unavailable.')}
          <Button className="accent" onClick={() => void commission.reload()}>{t('重新查询', 'Check again')}</Button>
        </p>}
        {info?.state === 'bound' && <p>{t('本次真实委托已受理。', 'Live commission accepted.')} {info.reason} <CommissionLink /></p>}
        {available && history && <p className="warning">{t('真实委托仅限无历史的空白新作，构思须与保存的原话一致。', 'Live commissions require a new, blank story with no history and the original brief.')}</p>}
        {conflict && <p className="warning">{t('真实委托仅支持约一万字的中文现实情感轻悬疑短篇，请在原话中写明篇幅和题材。', 'State the required length and genre in your brief. Only a Chinese emotional mystery of about 10,000 characters is supported.')}</p>}
        {hasSkills && <p className={live ? 'warning' : 'muted small'}>{t('技能仅随本次本机委托使用。真实调用前请移除技能。', 'Skills are local to this demo task. Remove them before using live models.')}</p>}
        {live && commission ? available && !history && !conflict && !hasSkills && <CommissionConsent
          key={JSON.stringify([draft, version, config_version, info, blocked])} terms={info} input={input} disabled={busy || blocked}
          submit={async (methods, live) => {
            if (await run({ full: true, methods, live })) started()
          }} /> :
        <FullConfirmation key={String(live) + config_version + (live ? String(goal) + draft : '')} disabled={busy || blocked || live && hasSkills} methods={false} live={live}
          submit={async (methods, live) => {
            if (await run({ full: true, methods, live, config_version: scoped ? config_version : undefined, redo_of: retry?.job_id })) started()
          }} />}
      </>}
    </div>
  </section>
}
