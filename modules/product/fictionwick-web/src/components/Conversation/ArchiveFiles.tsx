import { useEffect, useState } from 'react'
import { useLanguage } from '../../i18n'
import { Attachments } from './Attachments'
import { inspectAttachment } from '../../services/attachments'
import type { Attachment } from '../../types/workspace'

export function ArchiveFiles({ project, ids, shared, remove }: { project: string; ids?: string[]; shared?: boolean; remove?: (id: string) => void }) {
  const { t } = useLanguage()
  const [items, set] = useState<Attachment[]>()
  const [error, fail] = useState(false)
  const identity = JSON.stringify(ids ?? [])
  useEffect(() => {
    const files: string[] = JSON.parse(identity)
    if (!files.length) return
    const controller = new AbortController()
    void Promise.all(files.map(id => inspectAttachment(project, id, controller.signal)))
      .then(rows => { if (!controller.signal.aborted) { set(rows); fail(false) } })
      .catch(() => { if (!controller.signal.aborted) fail(true) })
    return () => controller.abort()
  }, [project, identity])
  if (!ids?.length) return null
  return <>
    <small>{shared ? t('通用附件', 'Shared files') : t('专属附件', 'Passage files')}</small>
    {error ? <small role="alert">{t('暂时无法核对附件，请重新读取。', 'File unavailable. Reload to check again.')}</small> :
      <Attachments project={project} items={items?.filter(item => ids.includes(item.id))} remove={remove} />}
  </>
}
