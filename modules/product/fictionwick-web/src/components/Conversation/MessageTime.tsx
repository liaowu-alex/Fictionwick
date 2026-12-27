import { useLanguage } from '../../i18n'
import { clockText, fullTime } from '../../utils/time'
import './delivery.css'

export function MessageTime({ at, label, mine }: { at?: string; label: string; mine?: boolean }) {
  const { english } = useLanguage()
  const time = at && clockText(at, false, english)
  if (!at || !time) return null
  return <span className={'messageTime' + (mine ? ' sentTime' : '')}>
    {label}<time dateTime={at} title={fullTime(at, english)}>{time}</time>
  </span>
}
