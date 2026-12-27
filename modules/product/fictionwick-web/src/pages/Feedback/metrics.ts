import type { Metric, MetricName, Observation, Publication } from '../../types/feedback'
import type { Revision } from '../../types/workspace'

export const names: Record<MetricName, string> = {
  readers: '阅读人数', completion_rate: '完读率', conversion_rate: '付费转化率',
  recharge: '充值金额', retention_rate: '阅读留存', roi: '投流 ROI',
}

export const englishNames: Record<MetricName, string> = {
  readers: 'Readers', completion_rate: 'Completion rate', conversion_rate: 'Paid conversion',
  recharge: 'Top-up amount', retention_rate: 'Reader retention', roi: 'Ad ROI',
}

export const fields: Metric[] = [
  { name: 'readers', value: null, unit: 'count', definition: '期内去重阅读人数' },
  { name: 'completion_rate', value: null, unit: 'percent', definition: '完读人数占期内阅读人数' },
  { name: 'conversion_rate', value: null, unit: 'percent', definition: '付费人数占期内阅读人数' },
  { name: 'recharge', value: null, unit: 'amount', definition: '期内充值', currency: 'CNY' },
  { name: 'retention_rate', value: null, unit: 'percent', definition: '次日留存' },
  { name: 'roi', value: null, unit: 'ratio', definition: '回收额除以投放额' },
]

const englishDefinitions: Record<MetricName, string> = {
  readers: 'Unique readers in this period', completion_rate: 'Readers who finished / total readers',
  conversion_rate: 'Paying readers / total readers', recharge: 'Top-ups in this period',
  retention_rate: 'Next-day retention', roi: 'Revenue / ad spend',
}

// Definition text is part of the comparison criteria. Only translate the built-in defaults.
export function definitionLabel(metric: Metric, english: boolean) {
  return english && fields.some(f => f.name === metric.name && f.definition === metric.definition)
    ? englishDefinitions[metric.name] : metric.definition
}

const differenceLabels: Record<string, string> = {
  缺指标: 'missing metric', 未知值: 'unknown value', 单位: 'unit', 口径: 'definition', 分母: 'denominator',
  币种: 'currency', 投流条件: 'promotion', 平台: 'platform', 题材: 'genre', 收费分界: 'paywall', 观察期: 'period',
}
export function differenceList(items: string[], english: boolean) {
  return english ? items.map(item => differenceLabels[item] ?? item).join(', ') : items.join('、')
}

export function amount(m?: Metric, english = false) {
  if (english) {
    if (m?.value == null) return 'Unknown'
    return m.value + ({ count: m.value === '1' ? ' reader' : ' readers', percent: '%',
      amount: ' ' + (m.currency || 'currency unspecified'), ratio: '×' })[m.unit]
  }
  if (m?.value == null) return '未知'
  return m.value + ({ count: ' 人', percent: '%', amount: ' ' + (m.currency || '币种未填'), ratio: ' 倍' })[m.unit]
}

export function firstPaid(wall: Publication['paywall'], revision?: Revision) {
  if (wall.mode === 'free') return 0
  if (!revision) return undefined
  if (wall.mode === 'fixed_order') return wall.first_paid
  const end = revision.chapters.findIndex(c => c.id === wall.free_end_id)
  return end < 0 ? undefined : end + 2
}

export function boundary(pub: Publication, revision?: Revision, english = false) {
  const n = firstPaid(pub.paywall, revision)
  if (english) {
    if (n === undefined) return 'Paywall unverified'
    if (n === 0) return 'Free throughout'
    return 'Paid from chapter ' + n
  }
  if (n === undefined) return '待核对分界'
  if (n === 0) return '全篇免费'
  return (n > 1 ? '前 ' + (n - 1) + ' 章免费，' : '') + '第 ' + n + ' 章起收费'
}

const dayMicros = 86_400_000_000

function clockMicros(clock: string) {
  const [whole, fraction = ''] = clock.split(/[.,]/)
  const digits = whole.replaceAll(':', '').padEnd(6, '0')
  const seconds = Number(digits.slice(0, 2)) * 3600 + Number(digits.slice(2, 4)) * 60 + Number(digits.slice(4))
  return seconds * 1_000_000 + Number(fraction.slice(0, 6).padEnd(6, '0'))
}

// API-002 preserves the submitted ISO spelling. Resolve basic and extended times
// in Taipei, keeping the API's microsecond precision separate from the calendar day.
function taipeiTime(time: string, until = false) {
  const parts = /^(\d{4})-?(?:(\d\d)-?(\d\d)|W(\d\d)(?:-?([1-7]))?).([\d:.,]+)(Z|[+-][\d:.,]+)$/su.exec(time)
  if (!parts) return
  const [, year, month, day, week, weekday = '1', clock, zone] = parts
  const date = new Date(0)
  if (week) {
    // ISO week one contains January 4.
    date.setUTCFullYear(Number(year), 0, 4)
    date.setUTCDate(4 - (date.getUTCDay() || 7) + Number(weekday) + 7 * (Number(week) - 1))
  } else {
    date.setUTCFullYear(Number(year), Number(month) - 1, Number(day))
  }
  const offset = zone === 'Z' ? 0 : (zone[0] === '-' ? -1 : 1) * clockMicros(zone.slice(1))
  const local = clockMicros(clock) - offset + 8 * 3600 * 1_000_000
  const shift = Math.floor(local / dayMicros)
  const micros = local - shift * dayMicros
  // The end is exclusive. Only midnight belongs to the previous day's display.
  date.setUTCDate(date.getUTCDate() + shift - (until && micros === 0 ? 1 : 0))
  if (!Number.isFinite(date.getTime())) return
  return { date: date.toISOString().split('T')[0], micros }
}

export function dateInput(time: string, until = false) {
  return taipeiTime(time, until)?.date ?? ''
}

export function samePeriod(a: Observation, b: Observation) {
  return (['period_start', 'period_end'] as const).every(field => {
    const left = taipeiTime(a[field])
    const right = taipeiTime(b[field])
    return left && right && left.date === right.date && left.micros === right.micros
  })
}

export function midnight(date: string, until = false) {
  const instant = new Date(date + 'T00:00:00Z')
  if (until) instant.setUTCDate(instant.getUTCDate() + 1)
  return instant.toISOString().slice(0, 10) + 'T00:00:00+08:00'
}

export function period(row: Observation, english = false) {
  const start = taipeiTime(row.period_start)
  const end = taipeiTime(row.period_end, true)
  if (english) return start?.micros === 0 && end?.micros === 0 ? start.date + ' to ' + end.date
    : row.period_start + ' to ' + row.period_end + ' (exclusive)'
  if (start?.micros === 0 && end?.micros === 0) return start.date + ' 至 ' + end.date
  return row.period_start + ' 至 ' + row.period_end + ' 前'
}

export function differences(a: Observation, b: Observation, name: MetricName) {
  const left = a.metrics.find(m => m.name === name)
  const right = b.metrics.find(m => m.name === name)
  if (!left || !right) return ['缺指标']
  const reasons = []
  if (left.value === null || right.value === null) reasons.push('未知值')
  if (left.unit !== right.unit) reasons.push('单位')
  if (left.definition.trim() !== right.definition.trim()) reasons.push('口径')
  if ((left.unit === 'percent' || left.denominator != null || right.denominator != null) &&
    (!left.denominator || left.denominator !== right.denominator)) reasons.push('分母')
  if ((name === 'recharge' || left.currency || right.currency) &&
    (!left.currency?.trim() || left.currency.trim().toUpperCase() !== right.currency?.trim().toUpperCase())) reasons.push('币种')
  if (name === 'roi' && (!a.promotion?.trim() || a.promotion.trim() !== b.promotion?.trim())) reasons.push('投流条件')
  return reasons
}

export function publicationDifferences(pub: Publication, left: Revision, row: Observation,
  target: Publication, right: Revision, other: Observation) {
  const limits = []
  if (!pub.platform.trim() || pub.platform.trim() !== target.platform.trim()) limits.push('平台')
  if (!pub.genre?.trim() || pub.genre.trim() !== target.genre?.trim()) limits.push('题材')
  if (firstPaid(pub.paywall, left) !== firstPaid(target.paywall, right)) limits.push('收费分界')
  if (!samePeriod(row, other)) limits.push('观察期')
  return limits
}
