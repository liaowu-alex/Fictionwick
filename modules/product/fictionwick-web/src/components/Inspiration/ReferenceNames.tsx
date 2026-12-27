import { useLanguage } from '../../i18n'
import { attachmentLabel, type Inspiration } from '../../stores/inspirations'

export function ReferenceNames({ items }: { items: Inspiration[] }) {
  const { t, english } = useLanguage()
  return <>{[false, true].map(common => {
    const names = items.filter(item => (item.scope === 'batch') === common)
      .map(item => (item.skill ? t('技能 · ', 'Skill · ') : '') + attachmentLabel(item, english))
    if (!names.length) return null
    return <small key={String(common)} className={common ? 'commonRefs' : 'ownRefs'}>
      <span>{common ? t('通用', 'Shared') : t('专属', 'This passage')}</span> {names.join(t('、', ', '))}
    </small>
  })}</>
}
