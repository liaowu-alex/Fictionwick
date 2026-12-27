import { archiveSync } from '../../stores/archives'
import { useMemo, useState } from 'react'
import { RiCheckLine } from '@remixicon/react'
import { Button, Input } from '../../boardui'
import { useLanguage } from '../../i18n'
import { scoped } from '../../stores/access'
import { ideaLabels, ideaSummary, type Inspiration } from '../../stores/inspirations'
import { ImportDialog, PreviewList } from '../Library/ImportDialog'
import { ideaSegments } from '../Library/libraryText'

export function IdeaTags({ tags, choose }: { tags: string[]; choose: (tags: string[]) => void }) {
  const { t } = useLanguage()
  return <div className="ideaCategory" role="group" aria-label={t('写法标签', 'Technique tags')}>
    <span>{t('写法标签，可多选', 'Choose one or more techniques')}</span>
    {Object.keys(ideaLabels).map(tag => <Button key={tag} aria-pressed={tags.includes(tag)}
      onClick={() => choose(tags.includes(tag) ? tags.filter(value => value !== tag) : [...tags, tag])}>
      {tags.includes(tag) && <RiCheckLine />}{t(tag, ideaLabels[tag])}
    </Button>)}
  </div>
}

export function IdeaImport({ tag, save, cancel }: {
  tag: string; save: (items: Inspiration[]) => Promise<void>; cancel: () => void
}) {
  const { t } = useLanguage()
  const [content, setContent] = useState('')
  const [split, setSplit] = useState(true)
  const [tags, choose] = useState(tag ? [tag] : [])
  const [excluded, omit] = useState<number[]>([])
  const [error, warn] = useState('')
  const parts = useMemo(() => ideaSegments(content, split), [content, split])
  const count = parts.length - excluded.length
  const [busy, lock] = useState(false)
  const ids = useMemo(() => parts.map(() => crypto.randomUUID()), [parts])
  async function confirm() {
    if (busy || !count || !tags.length) return
    lock(true)
    try {
      await save(parts.flatMap((text, index) => excluded.includes(index) ? [] :
        [{ id: ids[index], text, tags, summary: ideaSummary(text) }]))
    } catch {
      warn(archiveSync ? t('未全部同步，请核对已导入的记录后重试。', 'Some ideas were not synced. Check the list and retry.') : t('未能导入，请减少选中内容或检查浏览器存储。', 'Import failed. Select fewer passages or check browser storage.'))
    } finally { lock(false) }
  }
  return <ImportDialog busy={busy} title={t('导入灵感', 'Import ideas')} cancel={cancel} confirm={confirm} error={error}
    action={count ? t('导入 ' + count + ' 条', 'Import ' + count) : t('导入', 'Import')} disabled={!count || !tags.length}
    load={file => { setContent(file.text); omit([]); warn('') }}>
    <small>{archiveSync ? t('保存在本人账号。', 'Saved to your account. ') : scoped ? t('仅本次登录可用。', 'Available for this session. ') : t('保存在本机浏览器。', 'Stored in this browser. ')}
      {t('所选摘录会使用同一组标签，导入后可以逐条编辑。引用并发送时才交给总监。',
        'Selected passages share these tags. Edit them individually after import. Only references you send reach the director.')}</small>
    <IdeaTags tags={tags} choose={choose} />
    {!!content && <>
      <div className="importRow">
        <strong>{t('已选 ', 'Selected ')}{count} / {parts.length}</strong>
        <label className="importCheck">
          <Input type="checkbox" checked={split} onChange={e => { setSplit(e.target.checked); omit([]) }} />
          {t('按空行拆分', 'Split at blank lines')}
        </label>
      </div>
      <PreviewList items={parts}>{(text, index) =>
        <label className="importCheck">
          <Input type="checkbox" checked={!excluded.includes(index)}
            onChange={e => omit(e.target.checked ? excluded.filter(i => i !== index) : [...excluded, index])} />
          <span>{text}</span>
        </label>
      }</PreviewList>
    </>}
  </ImportDialog>
}
