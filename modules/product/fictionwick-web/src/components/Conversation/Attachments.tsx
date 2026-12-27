import { useLanguage } from '../../i18n'
import { useEffect, useRef, useState } from 'react'
import { RiCloseLine, RiDownloadLine, RiFileTextLine, RiImageLine, RiRefreshLine } from '@remixicon/react'
import { Button, Dialog } from '../../boardui'
import { fetchFile, type Item } from '../../services/attachments'
import './attachments.css'

function size(bytes: number) {
  return bytes < 1024 ? bytes + ' B' : bytes < 1048576 ? Math.ceil(bytes / 1024) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB'
}

function FilePreview({ item, project, remove, busy }: {
  item: Item; project?: string; remove?: () => void; busy?: boolean
}) {
  const { t } = useLanguage()
  const { id, name, mime, file } = item
  const image = mime.startsWith('image/')
  const text = mime.startsWith('text/')
  const frame = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [load, request] = useState(0)
  const [error, fail] = useState(false)
  const [url, show] = useState('')
  const [snippet, read] = useState('')
  useEffect(() => {
    if (!image || load) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) request(1)
    })
    observer.observe(frame.current!)
    return () => observer.disconnect()
  }, [image, load])
  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    let link = ''
    async function preview() {
      const blob = file ?? await fetchFile(project!, id, controller.signal)
      const excerpt = text ? await blob.slice(0, 8192).text() : ''
      if (controller.signal.aborted) return
      link = URL.createObjectURL(image ? blob.slice(0, blob.size, mime) : blob)
      show(link)
      read(excerpt)
    }
    void preview().catch(() => { if (!controller.signal.aborted) fail(true) })
    return () => {
      controller.abort()
      if (link) URL.revokeObjectURL(link)
    }
  }, [file, project, id, image, mime, text, load])
  const retry = () => { fail(false); request(load + 1) }
  const artwork = image && url ? <img src={url} alt="" /> : image ? <RiImageLine /> : <RiFileTextLine />
  const label = name.split('.').at(-1)?.toUpperCase() + ' · ' + size(item.size)
  return <div ref={frame} className="attachment">
    <Button className="fileOpen" aria-label={t('预览 ', 'Preview ') + name} title={name} onClick={() => {
      if (!load || error) retry()
      dialog.current?.showModal()
    }}>
      {artwork}
      <span><b className="cut">{name}</b><small>{error ? t('加载失败，点此重试', 'Preview failed. Retry') : label}</small></span>
    </Button>
    {remove && <Button className="fileRemove" aria-label={t('移除 ', 'Remove ') + name} disabled={busy} onClick={remove}><RiCloseLine /></Button>}
    <Dialog ref={dialog} className="fileViewer" aria-label={t('附件预览 ', 'Attachment preview · ') + name} onClick={event => {
      if (event.target === dialog.current) dialog.current.close()
    }}>
      <header>
        <strong className="cut" title={name}>{name}</strong>
        {url && <a href={url} download={name} aria-label={t('下载附件', 'Download attachment')} title={t('下载附件', 'Download attachment')}><RiDownloadLine /></a>}
        <Button aria-label={t('关闭预览', 'Close preview')} onClick={() => dialog.current?.close()}><RiCloseLine /></Button>
      </header>
      {error ? <Button onClick={retry}><RiRefreshLine />{t('加载失败，重新读取', 'Could not load. Retry')}</Button>
        : !url ? <p role="status">{t('正在读取…', 'Loading…')}</p>
        : image ? <img src={url} alt={name} />
        : text ? <pre className="scroll">{snippet}{item.size > 8192 && t('\n… 下载后查看完整内容', '\n… Download to read the entire file.')}</pre>
        : <p><RiFileTextLine />{label}{t('　下载后查看 PDF 原件', ' · Download the original PDF to read it.')}</p>}
    </Dialog>
  </div>
}

export function Attachments({ items, project, remove, busy }: {
  items?: Item[]; project?: string; remove?: (id: string) => void; busy?: boolean
}) {
  const { t } = useLanguage()
  if (!items?.length) return null
  return <div className={'attachments scroll ' + (remove ? 'pendingFiles' : 'sentFiles')} role="group"
    aria-label={remove ? t('待发送附件', 'Attachments to send') : t('消息附件', 'Message attachments')}>
    {items.map(item => <FilePreview key={item.id} item={item} project={project} busy={busy}
      remove={remove && (() => remove(item.id))} />)}
  </div>
}
