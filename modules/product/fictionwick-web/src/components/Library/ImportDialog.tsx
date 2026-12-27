import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { RiCloseLine, RiFileUploadLine } from '@remixicon/react'
import { Button, Dialog, Input } from '../../boardui'
import { useLanguage } from '../../i18n'
import { read_source } from '../../utils/files'
import type { TextFile } from './libraryText'
import './importDialog.css'

type Props = {
  title: string
  children: ReactNode
  cancel: () => void
  confirm: () => void
  action: string
  disabled?: boolean
  busy?: boolean
  error?: string
  load?: (file: TextFile) => void
}

// Avoid mounting thousands of disclosure panels or checkboxes for a large
// file. The counts and final confirmation always apply to the full selection.
export function PreviewList<T>({ items, children }: {
  items: T[]; children: (item: T, index: number) => ReactNode
}) {
  const { t } = useLanguage()
  const [visible, expand] = useState(50)
  return <>
    <ol className="importList">{items.slice(0, visible).map((item, index) =>
      <li key={index}>{children(item, index)}</li>)}</ol>
    {visible < items.length && <Button onClick={() => expand(visible + 50)}>
      {t('显示更多', 'Show more')} · {visible} / {items.length}
    </Button>}
  </>
}

// All three imports read a file locally. Only a separate confirmation commits the preview.
export function ImportDialog({ title, children, cancel, confirm, action, disabled, busy, error, load }: Props) {
  const { t } = useLanguage()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [failure, fail] = useState('')
  useLayoutEffect(() => { dialog.current?.showModal() }, [])
  async function read(files: FileList | null) {
    if (!files?.length || !load || reading || busy) return
    if (files.length > 1) return fail(t('请一次选择一个文件。', 'Choose one file at a time.'))
    const file = files[0]
    setReading(true)
    fail('')
    try {
      const source = await read_source(file)
      load(source)
      setFileName(source.name)
    } catch (err) {
      fail(t(err instanceof Error ? err.message : '读取失败，请重新选择文件。',
        'Choose a non-empty UTF-8 .txt or .md file up to 24 MiB.'))
    } finally {
      setReading(false)
    }
  }
  return <Dialog className="libraryDialog" aria-labelledby={id} ref={dialog}
    onClose={cancel} onCancel={e => { if (busy) e.preventDefault() }}
    onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation() }}>
    <div className="importTop">
      <h2 id={id}>{title}</h2>
      <Button aria-label={t('关闭', 'Close')} onClick={() => dialog.current?.close()} disabled={busy}><RiCloseLine /></Button>
    </div>
    <div className="importContent scroll">
      {load && <>
        <Input ref={picker} type="file" hidden accept=".txt,.md" disabled={reading || busy} onChange={event => {
          void read(event.currentTarget.files)
          event.currentTarget.value = ''
        }} />
        <Button className="importDrop" disabled={reading || busy} onClick={() => picker.current?.click()}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void read(e.dataTransfer.files) }}>
          <RiFileUploadLine />
          <span>{reading ? t('正在读取…', 'Reading…') : fileName || t('选择文件或拖放到这里', 'Choose a file or drop it here')}
            <small>{fileName && t('更换文件 · ', 'Replace file · ')}TXT / MD · UTF-8</small></span>
        </Button>
        {failure && <p role="alert">{failure}{fileName && t('下方仍是上一份文件的预览。', ' The previous file is still shown.')}</p>}
      </>}
      {children}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="importActions">
      <Button disabled={busy} onClick={() => dialog.current?.close()}>{t('取消', 'Cancel')}</Button>
      <Button className="primary" onClick={confirm} disabled={!!disabled || !!busy || reading}>
        {busy ? t('正在保存…', 'Saving…') : action}
      </Button>
    </div>
  </Dialog>
}
