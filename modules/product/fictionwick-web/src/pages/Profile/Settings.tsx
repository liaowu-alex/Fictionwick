import { archiveSync, retryArchive, useArchiveProblems } from '../../stores/archives'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  RiArrowLeftLine, RiBarChartBoxLine, RiCloseLine, RiQuillPenLine, RiNotification3Line,
  RiShieldCheckLine, RiSettings4Line, RiUser3Line,
} from '@remixicon/react'
import { Button, Dialog, Disclosure, Summary } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useLanguage } from '../../i18n'
import { NotificationSettings } from './NotificationSettings'
import { GeneralSettings } from './GeneralSettings'
import { AccountSettings, DataSettings } from './PersonalSettings'
import { UsageSettings } from './UsageSettings'
import { WritingSettings } from './WritingSettings'
import './settings.css'

const sections = [
  ['general', '通用设置', 'General', RiSettings4Line],
  ['writing', '创作偏好', 'Writing', RiQuillPenLine],
  ['usage', '用量与费用', 'Usage & costs', RiBarChartBoxLine],
  ['alerts', '通知设置', 'Notifications', RiNotification3Line],
  ['account', '账号与安全', 'Account & security', RiUser3Line],
  ['privacy', '数据与隐私', 'Data & privacy', RiShieldCheckLine],
] as const
export type SettingsSection = typeof sections[number][0]

export default function Settings({ initial, close, exit }: {
  initial: SettingsSection; close: () => void; exit: () => void
}) {
  const { t, mood } = useLanguage()
  const [current, choose] = useState(initial)
  const [detail, openDetail] = useState(initial !== 'general')
  const [error, warn] = useState(false)
  const issue = useArchiveProblems().find(row => row.pending.archive_kind === 'preferences')
  const selected = sections.find(s => s[0] === current) ?? sections[0]
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    const node = dialog.current!
    const focus = document.activeElement
    node.showModal()
    return () => {
      node.close()
      if (focus instanceof HTMLElement && focus.isConnected) focus.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    if (!matchMedia('(max-width: 680px)').matches) return
    if (detail) heading.current?.focus({ preventScroll: true })
    else titleRef.current?.focus({ preventScroll: true })
  }, [current, detail])
  useEffect(() => {
    function problem() { warn(true) }
    function saved() { warn(false) }
    window.addEventListener('fictionwick:preference-error', problem)
    window.addEventListener('fictionwick:preferences', saved)
    return () => {
      window.removeEventListener('fictionwick:preference-error', problem)
      window.removeEventListener('fictionwick:preferences', saved)
    }
  }, [])
  function dismiss() {
    if (!dialog.current?.querySelector('[aria-busy=true]')) close()
  }
  const title = t('设置','Settings')
  return createPortal(<Dialog ref={dialog} className="prefDialog" data-detail={detail} data-mood={mood}
    aria-label={title}
    onCancel={e => { e.preventDefault(); dismiss() }}
    onClick={e => {
      if (e.target !== e.currentTarget) return
      const box = e.currentTarget.getBoundingClientRect()
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dismiss()
    }}>
    <aside className="prefSidebar">
      <h1 ref={titleRef} tabIndex={-1}>{title}</h1>
      <nav aria-label={t('设置分类','Settings categories')}>
        {sections.map(([id,zh,en,Icon]) => <Button key={id} data-section={id}
          aria-current={current === id ? 'page' : undefined} onClick={() => {
            if (dialog.current?.querySelector('[aria-busy=true]')) return
            choose(id); openDetail(true)
          }}>
          <Icon aria-hidden /><span>{t(zh,en)}</span><Chevron direction="right" />
        </Button>)}
      </nav>
    </aside>
    <section className="prefMain">
      <header className="prefHeader">
        <Button className="prefBack" aria-label={t('返回设置','Back to settings')} onClick={() => {
          if (dialog.current?.querySelector('[aria-busy=true]')) return
          if (current === 'account') choose('general')
          openDetail(false)
        }}><RiArrowLeftLine /></Button>
        <h2 ref={heading} tabIndex={-1}>{t(selected[1], selected[2])}</h2>
      </header>
      <div className="prefContent scroll" key={current}>
        {issue && <div role="alert">{issue.warning}
          {issue.remote && <Disclosure><Summary>{t('查看新版', 'View newer version')}</Summary><pre>{JSON.stringify(issue.remote.value,null,2)}</pre></Disclosure>}
          <Button onClick={() => void retryArchive(issue)}>{issue.remote ? t('按新版重新提交', 'Resubmit') : t('重试', 'Retry')}</Button>
        </div>}
        {error && !archiveSync && <p role="alert">{t('无法保存更改，请检查浏览器存储权限后重试。','Could not save. Check your browser storage and try again.')}</p>}
        {current === 'general' && <GeneralSettings />}
        {current === 'writing' && <WritingSettings />}
        {current === 'usage' && <UsageSettings />}
        {current === 'alerts' && <NotificationSettings />}
        {current === 'account' && <AccountSettings exit={exit} />}
        {current === 'privacy' && <DataSettings />}
      </div>
    </section>
    <Button className="prefClose" aria-label={t('关闭设置','Close settings')} onClick={dismiss}><RiCloseLine /></Button>
  </Dialog>, document.getElementById('root')!)
}
