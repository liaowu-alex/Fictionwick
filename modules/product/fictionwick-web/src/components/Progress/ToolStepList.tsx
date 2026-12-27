import { useId, useState } from 'react'
import { RiCheckboxCircleLine, RiCloseCircleLine, RiErrorWarningLine, RiPauseCircleLine, RiQuestionLine, RiTimeLine } from '@remixicon/react'
import { Button } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useLanguage } from '../../i18n'
import type { ToolStep } from './toolSteps'

const icons = {
  running: RiTimeLine, completed: RiCheckboxCircleLine, paused: RiPauseCircleLine, failed: RiErrorWarningLine,
  waiting: RiQuestionLine, cancelled: RiCloseCircleLine, unconfirmed: RiQuestionLine,
}

export function ToolStepList({ rows, delivered }: { rows: ToolStep[]; delivered: boolean }) {
  const { t } = useLanguage()
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  if (!rows.length) return null
  const states = {
    running: t('进行中', 'In progress'), completed: t('已完成', 'Done'), paused: t('已暂停', 'Paused'),
    failed: t('失败', 'Failed'), waiting: t('待确认', 'Awaiting input'),
    cancelled: t('已停止', 'Stopped'), unconfirmed: t('未收到结果', 'No result'),
  }
  const recent = rows.filter((row, i) => row.state === 'running' || i >= rows.length - 3)
  const canExpand = delivered || recent.length < rows.length
  const visible = expanded ? rows : delivered ? [] : recent
  const done = rows.filter(row => row.state === 'completed').length
  const heading = <>
    {t('工具调用步骤', 'Tool steps')}
    <small>{t(`已完成 ${done} / ${rows.length}`, `${done} of ${rows.length} done`)}</small>
  </>
  return <div className="toolSteps">
    {canExpand
      ? <Button className="toolStepToggle" aria-expanded={expanded} aria-controls={id}
          title={expanded ? t('收起调用步骤', 'Collapse steps') : t('查看全部调用步骤', 'Show all steps')}
          onClick={() => setExpanded(!expanded)}>{heading}<Chevron /></Button>
      : <div className="toolStepHeading">{heading}</div>}
    <ol id={id} aria-label={t('工具调用步骤', 'Tool steps')} aria-live={delivered ? 'off' : 'polite'}
      role="list" hidden={!visible.length} className="toolStepRows">
      {visible.map(({ seq, role, action, state }) => {
        const Icon = icons[state]
        return <li key={seq} className="toolStep" data-state={state} aria-atomic="true">
          <Icon aria-hidden="true" />
          <span className="toolStepRole">{role}</span>
          <span>{action}</span>
          <small>{states[state]}</small>
        </li>
      })}
    </ol>
  </div>
}
