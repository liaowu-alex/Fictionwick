import { useState } from 'react'
import { Button } from '../../boardui'
import { useLanguage } from '../../i18n'
import { usePreferences } from './preferences'

type AlertKey = 'showDots' | 'quiet' | 'taskSound' | 'desktopAlert' | 'notifyReply' | 'notifyFull' | 'notifyAttention' | 'notifyFailure'

export function NotificationSettings() {
  const { prefs, update } = usePreferences()
  const { t } = useLanguage()
  const [requesting, request] = useState(false)
  const [dismissed, dismiss] = useState(false)
  const supported = typeof Notification !== 'undefined' && window.isSecureContext && typeof Notification.requestPermission === 'function'
  const permission = supported ? Notification.permission : undefined
  const blocked = permission === 'denied'
  async function toggleDesktop() {
    if (prefs.desktopAlert && permission === 'granted') { update({ desktopAlert: false }); return }
    request(true)
    try {
      const result = permission === 'granted' ? permission : await Notification.requestPermission()
      dismiss(result !== 'granted')
      update({ desktopAlert: result === 'granted' })
    } catch { dismiss(true) }
    finally { request(false) }
  }
  function row(key: AlertKey, label: string, hint?: string) {
    const desktop = key === 'desktopAlert'
    const checked = prefs[key] && (!desktop || permission === 'granted')
    const disabled = (desktop && (!supported || blocked || requesting)) ||
      (key === 'taskSound' && typeof AudioContext === 'undefined')
    return <div className="prefRow">
      <div><strong>{label}</strong>{hint && <small>{hint}</small>}</div>
      <Button className="prefSwitch" role="switch" aria-label={label} aria-checked={checked} disabled={disabled}
        onClick={() => desktop ? void toggleDesktop() : update({ [key]: !checked })} />
    </div>
  }
  return <>
    <section className="prefGroup">
      <h3>{t('提醒方式', 'How to notify me')}</h3>
      {row('quiet', t('免打扰', 'Do not disturb'), t('暂停桌面通知和提示音，保留作品状态。', 'Silence desktop alerts and sounds without hiding story activity.'))}
      {row('showDots', t('作品状态圆点', 'Story activity dots'), t('在作品旁显示进行中和未读提示。', 'Show work in progress and new results beside stories.'))}
      {row('desktopAlert', t('桌面通知', 'Desktop notifications'), !supported
        ? t('当前浏览器环境不支持桌面通知。', 'Desktop notifications aren’t available in this browser.')
        : blocked ? t('浏览器已拦截通知。请在网站权限中允许通知。', 'Notifications are blocked. Allow them in site permissions.')
        : dismissed ? t('尚未获得通知权限。', 'Notifications haven’t been allowed yet.')
        : t('工作台打开时提醒，不显示书名或对话内容。', 'While the studio is open. Story titles and messages stay private.'))}
      {row('taskSound', t('任务提示音', 'Task sound'), typeof AudioContext === 'undefined'
        ? t('当前浏览器不支持提示音。', 'Audio isn’t supported in this browser.')
        : t('收到提醒时播放一声水滴音。', 'Play a water drop when a task update arrives.'))}
    </section>
    <section className="prefGroup">
      <h3>{t('提醒内容', 'Notify me about')}</h3>
      {row('notifyReply', t('总监回复', 'Director replies'))}
      {row('notifyFull', t('整篇委托完成', 'Whole-story delivery'))}
      {row('notifyAttention', t('任务需要处理', 'Tasks that need attention'), t('需要你确认、补充信息或继续暂停的任务。', 'When a task is paused or needs your input.'))}
      {row('notifyFailure', t('任务失败', 'Task failures'))}
    </section>
  </>
}
