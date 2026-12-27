import { useLanguage } from '../../i18n'
import type { JobBrief } from '../../types/jobs'
import { clockText, fullTime } from '../../utils/time'
import './progress.css'

function duration(ms: number, t: ReturnType<typeof useLanguage>['t']) {
  if (ms < 1000) return t('不足 1 秒', 'Under 1s')
  const seconds = Math.round(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  return [
    hours && hours + t(' 小时', 'h'),
    minutes % 60 && minutes % 60 + t(' 分', 'm'),
    seconds % 60 && seconds % 60 + t(' 秒', 's'),
  ].filter(Boolean).join(' ')
}

function Stamp({ label, at, seconds }: { label: string; at: string; seconds: boolean }) {
  return <time dateTime={at} title={fullTime(at)}>{label} {clockText(at, seconds)}</time>
}

export function JobTiming({ job, replyAt }: { job: JobBrief; replyAt?: string }) {
  const { t } = useLanguage()
  // Elapsed time is measured by the worker. It excludes pauses and cannot
  // reconstruct the handover time of older jobs that didn't record one.
  const delivered = job.status === 'ready' ||
    (job.status === 'completed' && ['chapter', 'edit', 'full'].includes(job.scope))
  const finish = delivered ? t('交付', 'Delivered') : job.status === 'completed' ? t('完成', 'Completed') : t('结束', 'Ended')
  const final = ['ready', 'completed', 'cancelled'].includes(job.status)
  const end = final && (job.finished_at || replyAt)
  const seconds = !!end && clockText(job.created_at) === clockText(end)
  return <span className="jobTiming muted">
    <Stamp label={job.status === 'running' && ['discuss', 'plan'].includes(job.scope) ? t('已送达', 'Delivered') : t('开始', 'Started')} at={job.created_at} seconds={seconds} />
    {end && <Stamp label={job.finished_at ? finish : t('最后回复', 'Latest reply')} at={end} seconds={seconds} />}
    {Number.isFinite(job.elapsed_ms) && <span title={t('累计运行时间，不含暂停和等待作者的时间', 'Total runtime excludes pauses and time waiting for the author')}>
      {final ? t('用时', 'Duration') : t('已用', 'Elapsed')} {duration(job.elapsed_ms, t)}
    </span>}
  </span>
}
