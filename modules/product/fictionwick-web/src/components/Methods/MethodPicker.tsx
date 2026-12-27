import { useLanguage } from '../../i18n'
import { Button, Input } from '../../boardui'
import { useState } from 'react'
import { RiCheckboxCircleLine, RiErrorWarningLine, RiSearchLine } from '@remixicon/react'
import { hasRole } from '../../stores/access'
import { useWorkspace } from '../../stores/workspace'
import type { MethodRequest, MethodView } from '../../types/methods'
import type { Project } from '../../types/workspace'

export function MethodNotice({ project }: { project: Project }) {
  const { t } = useLanguage()
  if (!hasRole('author') || !project.holds?.length) return null
  const reselect = project.holds.some(h => h.reason === 'reselect')
  const targets = new Set(project.holds.filter(h => h.reason === 'recheck').map(h => h.target_id))
  const affected = [
    project.plans.some(plan => targets.has(plan.id)) && t('构思', 'the outline'),
    project.candidates.some(candidate => targets.has(candidate.id)) && t('候选稿', 'the candidate draft'),
  ].filter(Boolean)
  return <p className="warning methodNotice" role="status">
    <RiErrorWarningLine /> {reselect && t('请重新选择本作手法。', 'Choose techniques for this work again. ')}
    {targets.size > 0 && t((affected.join('和') || '本作部分内容') + '待复核。',
      'Review required for ' + (affected.join(' and ') || 'part of this work') + '. ')}{t('已有正文保留。', 'Your existing text is preserved.')}
  </p>
}

type Choice = Exclude<MethodRequest, { action: 'search' }>

export function MethodPicker({ expanded = false }: { expanded?: boolean }) {
  const { t } = useLanguage()
  const { data: { project, version }, busy, methods } = useWorkspace()
  const [open, setOpen] = useState(expanded)
  const [query, setQuery] = useState('')
  const [view, setView] = useState<MethodView>()
  const [confirm, setConfirm] = useState<Choice>()
  const [pending, setPending] = useState(false)
  if (!hasRole('author') || !project) return null
  const stale = (view && view.version !== version) || (confirm && confirm.version !== version)
  const error = view?.error || (stale ? t('本作有变化，请重新查找后选择。', 'This work has changed. Repeat the search before selecting.') : '')
  const names = pending || error ? [] : view?.names ?? project.names ?? []

  async function submit(request: MethodRequest) {
    if (busy || pending) return
    setPending(true)
    setConfirm(undefined)
    setView(undefined)
    const result = await methods(request)
    setView(result)
    setPending(false)
  }

  return <section className="methodPicker" aria-label={t('本作手法选择', 'Techniques for this work')}>
    <div className="spread">
      <h3>{t('本作手法', 'Writing techniques')}</h3>
      <Button className="accent" aria-expanded={open} disabled={pending}
        onClick={() => { setConfirm(undefined); setOpen(!open) }}>
        <RiSearchLine />{open ? t('收起查找', 'Close search') : t('查找手法', 'Find techniques')}
      </Button>
    </div>
    <div className={'reveal' + (open ? ' open' : '')} inert={!open}>
      <div>
        <form className="row" onSubmit={event => {
          event.preventDefault()
          if (query.trim()) void submit({ action: 'search', query: query.trim() })
        }}>
          <Input type="search" autoComplete="off" aria-label={t('创作问题或手法名', 'Writing question or technique')} placeholder={t('创作问题或手法名', 'Writing question or technique')} value={query}
            disabled={pending} onChange={e => { setQuery(e.target.value); setConfirm(undefined) }} />
          <Button className="secondary" disabled={busy || pending || !query.trim()}>{t('查找', 'Search')}</Button>
        </form>
      </div>
    </div>
    {pending ? <p className="loading" role="status">{t('正在核对本作手法…', 'Checking techniques…')}</p> : error ? <p role="alert">{error}</p>
      : view?.notice ? <p className="saved" role="status"><RiCheckboxCircleLine /> {view.notice}</p>
      : view && !names.length && <p role="status" className="muted">{t('没有匹配的手法。可以换个问题，或继续原创。', 'No matches. Try another question or continue writing.')}</p>}
    {names.map(name => <div className="methodChoice" key={name}>
      <div className="spread">
        <strong>{name}</strong>
        {confirm?.name !== name && <div className="row">
          <Button className="secondary" disabled={busy}
            onClick={() => setConfirm({ action: 'select', name, version })}>{t('选用', 'Use')}</Button>
          <Button disabled={busy} onClick={() => setConfirm({ action: 'veto', name, version })}>{t('否决', 'Reject')}</Button>
        </div>}
      </div>
      {confirm?.name === name && <div className="row">
        <small className="muted">{confirm.action === 'select' ? t('仅用于本作，保留已锁定的安排。', 'Use only for this work. Locked decisions stay in place.')
          : t('本作后续不再使用这一手法。已锁定的安排和正文保留。', 'Stop using this technique for this work. Locked decisions and existing text stay in place.')}</small>
        <Button className="primary" disabled={busy} onClick={() => void submit(confirm)}>
          {confirm.action === 'select' ? t('确认选用', 'Confirm use') : t('确认否决', 'Confirm rejection')}
        </Button>
        <Button disabled={busy} onClick={() => setConfirm(undefined)}>{t('取消', 'Cancel')}</Button>
      </div>}
    </div>)}
  </section>
}
