import { ArchiveFiles } from './ArchiveFiles'
import { RiArrowRightUpLine } from '@remixicon/react'
import { Button, NumberPin } from '../../boardui'
import { useLanguage } from '../../i18n'
import { passageState } from './planPassages'
import type { QueueGroup } from './PassageQueue'
import { ReferenceNames } from '../Inspiration/ReferenceNames'
import './attachmentPreview.css'

export function AttachmentPreview({ group, choose }: { group: QueueGroup; choose: (id: string) => void }) {
  const { t } = useLanguage()
  return <ol className="attachmentPreview scroll" aria-label={t('每处实际发送的附件', 'Attachments by passage')}>
    {group.validRows.map((row, i) => {
      const { planned: order, mode, omit, skip } = passageState(row, group)
      const refs = order?.references ?? []
      const ownFiles = group.attachments?.ids(row.id)
      const commonFiles = order?.mode === 'edit' ? group.attachments?.ids()?.filter(id => !ownFiles?.includes(id)) : undefined
      const action = !order ? t('暂不发送', 'Not sent') : order.mode === 'edit' ? t('改写', 'Edit') : t('仅讨论', 'Discuss only')
      return <li key={row.id} className="previewRow" data-order={i + 1} data-mode={mode} data-skip={skip} data-omit={omit}>
        <Button className="reviewSelection" disabled={group.working} onClick={() => choose(row.id)}
          title={t('编辑第 ' + (i + 1) + ' 处', 'Edit selection ' + (i + 1))}>
          <NumberPin>{i + 1}</NumberPin><strong>{action}</strong>
          <span className="cut" title={row.text}>{row.text}</span><RiArrowRightUpLine />
        </Button>
        {order && <div className="plannedRefs">
          {group.attachments && <>
            <ArchiveFiles project={group.attachments.project} ids={ownFiles} />
            <ArchiveFiles project={group.attachments.project} ids={commonFiles} shared />
          </>}
          {refs.length ? <ReferenceNames items={refs} /> : !ownFiles?.length && !commonFiles?.length && <small>{t('无附件', 'No attachments')}</small>}
        </div>}
      </li>
    })}
  </ol>
}
