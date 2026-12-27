import { useLanguage } from '../../i18n'
import { Button, Input } from '../../boardui'
import { useState } from 'react'
import { useWorkspace } from '../../stores/workspace'
import type { Decision, Project } from '../../types/workspace'

export function Agreement({ decision, project, manage = false }: { decision: Decision; project: Project; manage?: boolean }) {
  const { t } = useLanguage()
  const { save, busy } = useWorkspace()
  const [revoking, setRevoking] = useState(false)
  const [editing, setEditing] = useState(false)
  const [content, setContent] = useState(decision.content)
  const source = project.messages.find(message => message.id === decision.source.source_id)
  return <div className="line">
    <div className="spread">
      <strong>{decision.content}</strong>
      {decision.scope === 'task'
        ? <small>{decision.active ? t('仅本次讨论', 'This discussion only') : t('仅本次讨论，已失效', 'Discussion only · expired')}</small>
        : !decision.active ? <small>{t('旧约定，已失效', 'Expired decision')}</small>
        : decision.locked ? <small>{t('已锁定', 'Locked')}</small>
        : !editing && <Button className="accent" onClick={() => { setEditing(true); setContent(decision.content) }}>{t('订正', 'Edit')}</Button>}
    </div>
    <p className="muted small">{t('来自', 'From ')}{source ? t('「' + source.text + '」', '“' + source.text + '”') : t('作者约定', 'author decisions')}</p>
    {manage && decision.active && decision.scope === 'project' && !editing && <div className="row">
      {decision.locked
        ? <Button className="secondary" disabled={busy}
          onClick={() => save({ kind: 'unlock', decision_id: decision.id })}>{t('解除锁定', 'Unlock')}</Button>
        : revoking ? <>
          <Button className="accent" disabled={busy} onClick={() => save({ kind: 'decision', action: 'revoke',
            decision_id: decision.id, content: decision.content })}>{t('确认撤销此约定', 'Confirm removal')}</Button>
          <Button onClick={() => setRevoking(false)}>{t('取消', 'Cancel')}</Button>
        </> : <>
          <Button className="secondary" disabled={busy} onClick={() => save({ kind: 'decision', action: 'set',
            decision_id: decision.id, content: decision.content, locked: true })}>{t('锁定', 'Lock')}</Button>
          <Button disabled={busy} onClick={() => setRevoking(true)}>{t('撤销', 'Revoke')}</Button>
        </>}
    </div>}
    {editing && decision.active && !decision.locked && <form className="row" onSubmit={async event => {
      event.preventDefault()
      if (await save({ kind: 'decision', action: 'set', decision_id: decision.id, content: content.trim() })) {
        setEditing(false)
      }
    }}>
      <Input aria-label={t('订正约定', 'Edit decision')} value={content} onChange={event => setContent(event.target.value)} autoFocus />
      <Button className="primary" disabled={busy || !content.trim()}>{t('保存约定', 'Save decision')}</Button>
      <Button type="button" onClick={() => setEditing(false)}>{t('取消', 'Cancel')}</Button>
    </form>}
  </div>
}

export function Decisions({ project }: { project: Project }) {
  const { t } = useLanguage()
  const [expanded, setExpanded] = useState(false)
  const active = project.decisions.filter(d => d.active && d.scope === 'project')
  const rest = project.decisions.filter(d => !d.active || d.scope === 'task')
  if (!project.decisions.length) return null
  return <section className="box agreements">
    <h3>{t('本作约定', 'Story decisions')}</h3>
    {active.map(d => <Agreement key={d.id} project={project} decision={d} />)}
    {rest.length > 0 && <>
      <Button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? t('收起', 'Hide ') : t('查看', 'Show ')}{t('临时授权和旧约定（' + rest.length + '）', 'temporary permissions and earlier decisions (' + rest.length + ')')}
      </Button>
      <div className={'reveal' + (expanded ? ' open' : '')} inert={!expanded}>
        <div>{rest.map(d => <Agreement key={d.id} project={project} decision={d} />)}</div>
      </div>
    </>}
  </section>
}
