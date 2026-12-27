import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import { RiFileAddLine, RiHistoryLine } from '@remixicon/react'
import { useBatchList } from '../../hooks/useBatches'
import { useTools } from '../../router/useTools'

export function BatchLinks({ projectId }: { projectId?: string }) {
  const { t } = useLanguage()
  const { tool, visit } = useTools()
  const { list, error, reload } = useBatchList(projectId, !!projectId)
  return <>
    <Button aria-current={tool === 'register' ? 'page' : undefined} onClick={() => visit('register')}>
      <RiFileAddLine />{projectId ? t('提交本人小说', 'Add my manuscript') : t('新稿登记', 'Add manuscript')}
    </Button>
    {(!projectId || !!list?.items.length) && <Button aria-current={tool === 'batches' ? 'page' : undefined}
      onClick={() => visit('batches')}><RiHistoryLine />{projectId ? t('本作拆解记录', 'Analysis history') : t('批次进度', 'Batch progress')}</Button>}
    {error && <Button onClick={reload}>{t('重新查找本人稿件', 'Retry manuscript lookup')}</Button>}
  </>
}
