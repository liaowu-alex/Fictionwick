import { useLanguage } from '../../i18n'
import { memo } from 'react'
import { revisionParts, type RevisionPart, type RevisionRange } from './revisionDiff'
import './revisionInk.css'

export const RevisionInk = memo(function RevisionInk({ before, after, ranges, parts, activeChange }: {
  before: string; after: string; ranges?: readonly RevisionRange[]; parts?: readonly RevisionPart[]
  activeChange?: number
}) {
  const { t } = useLanguage()
  const items = parts ?? revisionParts(before, after, ranges)
  return <>{items.map(({ kind, text, change }, index) => {
    if (kind === 'same') return text
    const Tag = kind === 'remove' ? 'del' : 'ins'
    const label = kind === 'remove' ? t('删除', 'Removed') : t('新增', 'Added')
    const blank = text.trim() ? undefined : /[\r\n]/.test(text) ? t('换行', 'Line break') : t('空格', 'Space')
    return <Tag className="revisionInk" key={index} data-change={change} data-blank={blank}
      data-active={change && change === activeChange ? true : undefined}
      aria-label={label + t('', ' ') + (blank ?? text)}>{text}</Tag>
  })}</>
})

export function RevisionLegend({ author }: { author?: string }) {
  const { t } = useLanguage()
  return <span className="revisionLegend">
    {author && <strong>{author}</strong>}
    <span className="inkOld">{t('删除', 'Removed')}</span>
    <span className="inkNew">{t('新增', 'Added')}</span>
    <span>{t('原样保留', 'Unchanged')}</span>
  </span>
}
