import { RiArrowUpSLine, RiListCheck2 } from '@remixicon/react'
import { Button } from '../../boardui'
import { useLanguage } from '../../i18n'
import './resumePassages.css'

export function ResumePassages({ count, onOpen }: {
  count: number; onOpen: () => void
}) {
  const { t } = useLanguage()
  if (!count) return null
  const title = t('返回批注', 'Resume notes')
  return <Button type="button" className="resumePassages" aria-expanded={false}
    aria-label={title + t('，共 ' + count + ' 处', ', ' + count + ' selections')}
    onClick={onOpen} title={title}>
    <RiListCheck2 aria-hidden="true" /><span>{title}</span>
    <span className="resumeCount">{count}</span>
    <RiArrowUpSLine aria-hidden="true" />
  </Button>
}
