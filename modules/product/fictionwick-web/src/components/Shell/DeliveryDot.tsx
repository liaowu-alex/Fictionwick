import { useActivity } from '../../hooks/useStoryActivity'
import { useLanguage } from '../../i18n'
import type { Book } from '../../types/workspace'
import './deliveryDot.css'

export function DeliveryDot({ book }: { book: Book }) {
  const { t } = useLanguage()
  const activity = useActivity()
  const unread = activity?.unread.has(book.id)
  if (activity?.showDots === false || (!unread && !book.busy)) return null
  const label = unread ? t('有新回复', 'New result') : t('任务进行中', 'Task in progress')
  return <span className="deliveryDot" role="img" aria-label={label} title={label}
    data-delivery={unread ? 'unread' : 'running'} data-arrived={unread && activity?.arrived.has(book.id) || undefined} />
}
