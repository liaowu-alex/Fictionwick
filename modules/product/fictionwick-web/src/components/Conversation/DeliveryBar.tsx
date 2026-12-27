import { useLanguage } from '../../i18n'
import { useState, type RefObject } from 'react'
import { RiErrorWarningLine, RiRefreshLine } from '@remixicon/react'
import { Button } from '../../boardui'
import { useWorkspace } from '../../stores/workspace'
import { clockText, fullTime } from '../../utils/time'
import './delivery.css'

const failures: Record<string, string> = {
  '请重新验证身份。': 'Sign in again to continue.',
  '操作未完成，请稍后重试。': 'Could not complete the request. Try again shortly.',
  '隔离工作台只允许本机演示。': 'This workspace runs local demos only.',
  '暂时无法连接本机服务，请检查服务后重试。': 'Check the local service and try again.',
}

export function DeliveryBar({ input, stopped }: {
  input: RefObject<HTMLTextAreaElement | null>; stopped: boolean
}) {
  const { english, t } = useLanguage()
  const { files, inspirations, delivery, dismissDelivery, busy, draft, edit, run, guest } = useWorkspace()
  const [feedback, setFeedback] = useState<'copied' | 'error'>()
  if (!delivery) return null
  const { state, at, text, reason, kind, sample } = delivery
  const problem = reason && english ? failures[reason] ?? reason : reason
  const stamp = <time dateTime={at} title={fullTime(at, english)}>{clockText(at, false, english)}</time>
  if (state === 'sending' || state === 'saving') return <div className="deliveryBar sending" role="status">
    {state === 'saving' ? t('正在保存作品，尚未发送', 'Saving your work. Message not sent yet.') : t('正在发送', 'Sending')}{stamp}
  </div>

  const different = draft !== text
  const mismatched = !sample && (JSON.stringify(delivery.references ?? []) !== JSON.stringify(inspirations.references) ||
    !guest && JSON.stringify(delivery.fileIds ?? []) !== JSON.stringify(files.items.map(item => item.id)))
  const unknown = state === 'unknown'
  function resume() {
    if (guest) guest.send()
    else void run(kind, sample ? { sample: text } : { planIdea: text })
  }
  function restore() {
    // Keep any newer draft. Select only the failed message for replacement.
    const next = draft && different && !draft.includes(text) ? draft + '\n\n' + text : draft || text
    edit(next)
    dismissDelivery?.()
    input.current?.focus()
    requestAnimationFrame(() => {
      const start = next.lastIndexOf(text)
      if (start >= 0 && input.current?.value === next) input.current.setSelectionRange(start, start + text.length)
    })
  }
  return <div className="deliveryBar">
    <div role="alert" className="deliveryTitle"><RiErrorWarningLine />
      <strong>{unknown ? t('未确认送达', 'Delivery unconfirmed') : t('发送失败', 'Send failed')}</strong>
      {kind === 'plan' && <span>{t('整理构思', 'Story plan')}</span>}{stamp}
    </div>
    {different && <div className="cut" title={text}>{text}</div>}
    {mismatched && <p>{t('附件已变化，请核对后重新发送。未上传的文件需要重新选择。', 'Attachments changed. Review them before resending and reselect any files that did not upload.')}</p>}
    <p>{problem || (unknown ? t('没有收到回执。重试会先核对原任务，移除只影响本地草稿。', 'No receipt yet. Retry checks the original task first. Remove only clears the local draft.') : t('请检查内容，再试一次。', 'Check your message and try again.'))}</p>
    <div className="deliveryActions">
      <Button disabled={busy || stopped || mismatched || !!guest && different} onClick={resume}><RiRefreshLine />{t('重试', 'Retry')}</Button>
      <Button disabled={busy || !!guest && different && draft.length + text.length + 2 > 1200}
        onClick={restore} title={t('回到输入框修改，不会自动发送', 'Edit in the message box without sending')}>{t('编辑', 'Edit')}</Button>
      <Button onClick={async () => {
        try { await navigator.clipboard.writeText(text); setFeedback('copied') }
        catch { setFeedback('error') }
      }}>{t('复制', 'Copy')}</Button>
      <Button disabled={busy} title={t('仅移除本地失败记录和对应草稿', 'Remove this failed message and matching draft from this device only')} onClick={() => {
        if (draft === text) edit('')
        dismissDelivery?.(true)
        input.current?.focus()
      }}>{t('移除', 'Remove')}</Button>
      {feedback && <span role="status">{feedback === 'copied' ? t('已复制', 'Copied') : t('请手动复制', 'Copy manually')}</span>}
    </div>
  </div>
}
