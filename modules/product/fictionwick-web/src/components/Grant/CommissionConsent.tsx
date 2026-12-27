import { useEffect, useId, useState, type ReactNode } from 'react'
import { Button, Input } from '../../boardui'
import { useLanguage } from '../../i18n'
import { useWorkspace } from '../../stores/workspace'
import { notes } from '../../utils/requests'
import type { CommissionTerms } from '../../types/liveCommission'
import type { FillRequest } from '../../types/jobs'
import './commission.css'

// Revalidate terms while they are on screen. Confirmation is held only by the
// keyed subtree, never in the receipt, account preferences or local draft.
export function useCommissionWatch(watch: boolean) {
  const { commission, busy, refresh } = useWorkspace()
  const reload = commission?.reload
  useEffect(() => {
    if (!reload || !watch || busy) return
    let active = true
    let timer: number
    async function check() {
      if (!document.hidden) await Promise.all([reload?.(), refresh()])
      if (active) timer = window.setTimeout(check, 5000)
    }
    void check()
    return () => { active = false; window.clearTimeout(timer) }
  }, [reload, watch, busy, refresh])
}

export function CommissionLink() {
  const { t } = useLanguage()
  const { commission, open, busy, data: { project } } = useWorkspace()
  const info = commission?.info
  if (info?.state !== 'bound' || info.project_id === project?.id) return null
  return <Button className="accent" disabled={busy} onClick={() => {
    notes(info.project_id).set('focus_job', info.job_id)
    open(info.project_id)
  }}>{t('找回真实委托', 'Open live commission')}</Button>
}

export function CommissionConsent({ terms, input, disabled, submit, resume = false, review, revision, cancel, amendment }: {
  terms: CommissionTerms; input: string; disabled: boolean; resume?: boolean
  amendment?: boolean
  revision?: 'start' | 'continue'
  cancel?: () => void
  review?: ReactNode
  submit: (methods: false, live: NonNullable<FillRequest['live']>) => void
}) {
  const { t } = useLanguage()
  const [confirmed, confirm] = useState(false)
  const reviewId = useId()
  return <div className="commissionConsent stack compact" onKeyDown={event => {
    if (event.key === 'Escape' && cancel) { event.stopPropagation(); cancel() }
  }}>
    <strong>{t('中文现实情感轻悬疑短篇，目标 10,000 字', 'Chinese emotional mystery, target 10,000 characters')}</strong>
    <p className="commissionBrief" dir="auto">{input}</p>
    <p>{terms.model}　{t('检查已占', 'Checks used')} ¥{terms.check_cny}　{t('整篇上限', 'Total limit')} ¥{terms.cap_cny}</p>
    <p>{revision
      ? t('只发送原构思、本作生成的稿件、创作决定和试读反应。从四章初稿修订一次，只处理原问题和必要篇幅。短章必要时可补写超过三分之一。两位读者逐章复读后整篇审稿，合格后由你决定是否采纳。',
        'Only the original brief, generated drafts, story decisions and reactions are sent. One revision of the four original chapters addresses existing issues and length only. Short chapters may grow by over a third if needed. Two readers reread each chapter before a full review. You decide whether to accept a passing draft.')
      : t('只发送以上构思原话、本作生成的稿件、创作决定和试读反应。总监组织逐章双读和审稿，最多修订两轮，是否采纳由你决定。',
      'Only the brief above, generated draft, story decisions and reader reactions are shared. Two readers review each chapter. Up to two revision rounds. You decide whether to accept.')}</p>
    <p>{t('每步先预留，按步计费。关页、退出或换号后仍会继续计费。要停止后续调用，请主动暂停或结束任务。已发出的调用可能收费。',
      'Funds are reserved and charged per step. Closing the page, signing out or switching accounts does not stop billing. Pause or end the task to stop new calls. Calls already sent may incur charges.')}</p>
    <p className="warning">{revision === 'start'
      ? t('受理后即用掉本轮机会。即使复核未通过，已发送的步骤仍会计费。',
        'Acceptance uses this single revision. Calls may be charged even if the draft fails review.')
      : resume
      ? t('仍沿用原上限。已结费但没有有效结果的步骤，补做会再次计费。', 'The original cap remains. Repeating a paid step with no usable result incurs another charge.')
      : t('本次授权仅限一篇，受理后即使结束也不能再开。', 'This authorization covers one story. Ending an accepted task will not restore it.')}</p>
    {review && <p id={reviewId}>{review}</p>}
    <label className="fillChoice">
      <Input type="checkbox" checked={confirmed} disabled={disabled} aria-describedby={review ? reviewId : undefined}
        onChange={event => confirm(event.target.checked)} />
      <span>{t('我同意按上述范围发送并计费', 'I approve this scope and these charges')}</span>
    </label>
    <Button className="primary" disabled={disabled || !confirmed} onClick={() => {
      confirm(false)
      submit(false, { config_version: terms.config_version, cap_cny: terms.cap_cny })
    }}>{revision === 'start' ? t('从初稿修订一次并计费', 'Revise the first draft once and approve charges')
      : revision ? t('确认本次步骤并计费', 'Approve this step and its charges')
      : amendment ? t('同意这处修改并继续', 'Approve this change and continue')
      : resume ? t('确认继续并计费', 'Resume and approve charges') : t('确认真实委托并计费', 'Confirm live commission and charges')}</Button>
    {cancel && <Button className="accent" onClick={cancel}>{t('取消确认', 'Cancel confirmation')}</Button>}
  </div>
}
