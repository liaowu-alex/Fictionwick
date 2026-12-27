import { useLanguage } from '../../i18n'
import { useId, useRef } from 'react'
import { RiBarChartBoxLine, RiBookMarkedLine, RiFolderOpenLine, RiHistoryLine, RiMoreLine } from '@remixicon/react'
import { Button } from '../../boardui'
import { useTools } from '../../router/useTools'
import './projectTools.css'

export function ProjectTools() {
  const { t } = useLanguage()
  const label = t('本作工具', 'Story tools')
  const id = useId()
  const { visit } = useTools()
  const menu = useRef<HTMLDivElement>(null)
  const options = [
    ['memory', t('故事记忆', 'Story memory'), RiBookMarkedLine],
    ['sources', t('创作资料', 'Sources'), RiFolderOpenLine],
    ['history', t('作品记录', 'Story history'), RiHistoryLine],
    ['feedback', t('市场反馈', 'Market feedback'), RiBarChartBoxLine],
  ] as const
  return <div className="workTools">
    <Button aria-label={label} title={label} popoverTarget={id} onClick={e => {
      const target = menu.current
      if (!target) return
      const { right, bottom } = e.currentTarget.getBoundingClientRect()
      target.style.right = Math.max(12, window.innerWidth - right) + 'px'
      target.style.top = bottom + 6 + 'px'
      target.style.maxHeight = Math.max(80, window.innerHeight - bottom - 20) + 'px'
    }}><RiMoreLine /><span>{label}</span></Button>
    <div id={id} ref={menu} popover="auto" aria-label={label} role="group" className="workOptions scroll">
      {options.map(([key, name, Icon]) => <Button key={key} onClick={() => {
        menu.current?.hidePopover()
        visit(key, key === 'history' ? { tab: 'process' } : {})
      }}><Icon />{name}</Button>)}
    </div>
  </div>
}
