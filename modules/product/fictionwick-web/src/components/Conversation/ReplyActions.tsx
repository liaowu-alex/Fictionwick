import { useLanguage } from '../../i18n'
import { MessageTime } from './MessageTime'
import { Button } from '../../boardui'
import { useEffect, useState } from 'react'
import { RiBookmarkLine, RiBookmarkFill, RiCheckLine, RiFileCopyLine, RiRefreshLine } from '@remixicon/react'

export function ReplyActions({ at, text, saved, store, rethink, pending }: {
  at: string; text: string; saved: boolean; store: () => void; rethink?: () => void; pending: boolean
}) {
  const { t } = useLanguage()
  const [status, set] = useState<'copied' | 'error'>()
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => set(undefined), 2200)
    return () => clearTimeout(timer)
  }, [status])
  return <div className="replyActions">
    <MessageTime at={at} label={t('回复', 'Replied')} />
    <Button title={t('复制回复', 'Copy reply')} aria-label={t('复制回复', 'Copy reply')} onClick={async () => {
      try { await navigator.clipboard.writeText(text); set('copied') }
      catch { set('error') }
    }}>{status === 'copied' ? <RiCheckLine /> : <RiFileCopyLine />}</Button>
    {rethink && <Button title={t('换个方向 · 填入对话框', 'Try another direction in the message box')} aria-label={t('换个方向', 'Try another direction')} onClick={rethink}><RiRefreshLine /></Button>}
    <Button className="saveReply" disabled={pending} onClick={store}>
      {saved ? <RiBookmarkFill /> : <RiBookmarkLine />}{saved ? t('查看笔记', 'View note') : t('存为笔记', 'Save note')}
    </Button>
    {status && <small role="status">{status === 'error' ? t('请选中文字手动复制', 'Select the text and copy it manually.') : t('已复制', 'Copied')}</small>}
  </div>
}
