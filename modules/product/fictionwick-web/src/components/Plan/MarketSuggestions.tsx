import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import { useEffect, useState } from 'react'
import { readPlanChoices } from '../../services/jobs'
import { useWorkspace } from '../../stores/workspace'
import type { Job } from '../../types/jobs'
import type { Project } from '../../types/workspace'
import { explain } from '../../utils/requests'

export function MarketSuggestions({ project, plan }: { project: Project; plan?: string }) {
  const { t } = useLanguage()
  const states = {
    active: t('适用备选', 'Consider'), view_only: t('仅供对照', 'Compare only'), adopted: t('本作曾采用', 'Previously used'),
    stale: t('依据已修正，已停用', 'Evidence updated. Inactive.'), vetoed: t('本作已否决', 'Declined for this story'),
  }
  const { busy, saveFeedback } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [choices, setChoices] = useState<Job['results']>()
  const [error, setError] = useState('')
  const suggestions = project.suggestions.filter(s => !s.observation_ids.length)
  useEffect(() => {
    if (!open || !plan) return
    const abort = new AbortController()
    void readPlanChoices(project.id, plan, abort.signal).then(items => {
      if (!abort.signal.aborted) { setChoices(items); setError('') }
    }).catch(err => { if (!abort.signal.aborted) setError(explain(err)) })
    return () => abort.abort()
  }, [project.id, plan, open])
  if (!suggestions.length) return null
  return <section className="marketSuggestions">
    <Button className="accent" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? t('收起复盘建议', 'Hide insights') : t('查看复盘建议', 'View insights')}<span>{suggestions.length}</span>
    </Button>
    <div className={'reveal' + (open ? ' open' : '')} inert={!open}>
      <div>
        <p className="muted small">{t('只参考符合本作条件的抽象建议。否决仅影响本作，已采用的构思需重核。', 'Only applicable insights are shown. Declining one affects this story alone. Review any outlines that used it.')}</p>
        {error && <p role="alert">{error}</p>}
        {suggestions.map(item => {
          const choice = choices?.find(r => r.id === item.id)
          const usable = item.status === 'active' || item.status === 'adopted'
          return <section className="line" key={item.id}>
            <h3 className={usable ? 'saved' : 'warning'}>{states[item.status]}</h3>
            <p>{item.experiment}</p>
            <p className="muted">{item.conditions}{t('。', '. ')}{item.observation}{item.explanation}</p>
            <p><b>{t('反例与局限', 'Counterexamples and limits')}　</b>{item.counterexample}</p>
            {plan && choices && <p className="note">
              {choice ? choice.summary.replace(/^use　/u, t('采用　', 'Used · ')).replace(/^adapt　/u, t('调整　', 'Adapted · ')).replace(/^discard　/u, t('舍弃　', 'Skipped · ')) : t('本次构思未引用', 'Not used in this outline')}
            </p>}
            {item.status !== 'stale' && item.status !== 'vetoed' && (confirm === item.id ?
              <div className="row">
                <Button className="secondary" disabled={busy} onClick={() => setConfirm('')}>{t('取消', 'Cancel')}</Button>
                <Button className="primary" disabled={busy} onClick={async () => {
                  if (await saveFeedback({ kind: 'veto', suggestion_id: item.id })) setConfirm('')
                }}>{t('确认本作否决', 'Confirm dismissal')}</Button>
              </div> :
              <Button className="secondary" disabled={busy} onClick={() => setConfirm(item.id)}>{t('本作否决', 'Dismiss for this story')}</Button>
            )}
          </section>
        })}
      </div>
    </div>
  </section>
}
