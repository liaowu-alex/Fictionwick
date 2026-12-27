import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import type { ReactNode } from 'react'
import { RiArrowLeftLine, RiCheckboxCircleLine, RiErrorWarningLine } from '@remixicon/react'
import { useTools } from '../../router/useTools'
import { useWorkspace } from '../../stores/workspace'
import { roles, type Ledger, type ModelView, type Price } from '../../types/billing'
import { tasks } from '../../types/batches'
import { hasRole } from '../../stores/access'
import { Header } from './Shell'
import './billing.css'

export function BillingPage({ title, intro, children, actions }: {
  title: string; intro: string; children: ReactNode; actions?: ReactNode
}) {
  const { t } = useLanguage()
  const { data: { books }, open } = useWorkspace()
  const { params } = useTools()
  const book = books.find(b => b.id === params.get('project_id'))
  return <>
    <Header>
      <Button className="crumb" onClick={() => open(book?.id)}><RiArrowLeftLine />
        <span className="cut" title={book?.title}>{book?.title || (hasRole('admin') ? t('返回管理首页', 'Back to admin') : t('返回工作台', 'Back to studio'))}</span>
      </Button>
      <div className="actions">{actions}</div>
    </Header>
    <div className="scroll grow billing">
      <div className="page stack">
        <div><h1>{title}</h1><p className="muted">{intro}</p></div>
        {children}
      </div>
    </div>
  </>
}

export function ReadError({ error, retry }: { error: string; retry: () => void }) {
  const { t } = useLanguage()
  return <p role="alert">{error} <Button onClick={retry}>{t('重新读取费用', 'Reload costs')}</Button></p>
}

export function ConfigError({ error, conflict }: { error: string; conflict: boolean }) {
  const { t } = useLanguage()
  return error ? <div className="notice" role="alert">{error}
    {conflict && <Button onClick={() => window.location.reload()}>{t('放弃未保存的修改并重读配置', 'Discard unsaved changes and reload settings')}</Button>}
  </div> : null
}

const names: Record<string, string> = {
  flash: 'DeepSeek Flash', pro: 'DeepSeek Pro', kimi: 'Kimi', gemini: 'Google Gemini',
}

export function modelName(model: ModelView) {
  return names[model.id] || model.model
}

export function ModelStatus({ model }: { model: ModelView }) {
  const { t } = useLanguage()
  const missing = [!model.configured && t('缺少凭据', 'Missing credentials'), !model.priced && t('未核价', 'Pricing unverified')].filter(Boolean)
  return missing.length
    ? <small className="billingWarning"><RiErrorWarningLine /> {missing.join(t('、', ', '))}</small>
    : <small className="billingSuccess"><RiCheckboxCircleLine /> {t('已配置、已核价', 'Configured and priced')}</small>
}

const routeNames: Record<string, string> = { ...roles, ...tasks }
export function routeName(role: string) {
  return routeNames[role] ?? role
}

export const englishRoutes: Record<keyof typeof roles | keyof typeof tasks, string> = {
  director: 'Director', research: 'Research', planner: 'Planning', writer: 'Writing',
  reader: 'Reader', critic: 'Review', editor: 'Editing', test: 'Connection test',
  data: 'Analysis', verifier: 'Independent review',
}

export function ModelSummary({ model }: { model: ModelView }) {
  const { t } = useLanguage()
  const assigned = model.routes.filter(r => r !== 'reader').map(role => t(routeName(role), englishRoutes[role] ?? role))
  return <div className="line">
    <div className="spread">
      <h3>{modelName(model)}</h3><ModelStatus model={model} />
    </div>
    <small className="muted">{model.provider} / {model.model}</small>
    {!!assigned.length && <p>{assigned.join(t('、', ', '))}</p>}
    {model.readers.map(r => <p key={r.id}>{t('读者', 'Reader')} {r.id}　{r.preference}</p>)}
    {model.price && <PriceSummary price={model.price} />}
  </div>
}

export function beijingTime(time: string) {
  return new Date(Date.parse(time) + 8 * 3600000).toISOString().slice(0, 19)
}

export function PriceSummary({ price }: { price: Price }) {
  const { english } = useLanguage()
  if (english) return <div className="muted small">
    <p>{price.currency} / million tokens · Input {price.input} · Cache hit {price.hit} · Cache write {price.write}{price.cache_ttl ? ' (5 min)' : ''} · Output {price.output}</p>
    <p>{price.tier} · Off-peak multiplier {price.off_peak_factor} · Effective {beijingTime(price.effective_at).replace('T', ' ')} (Beijing time)</p>
    <p>Conversion to CNY × {price.fx_to_cny} · {price.fx_date} · {price.fx_basis}</p>
  </div>
  return <div className="muted small">
    <p>{price.currency} / 百万 token　输入 {price.input}　命中 {price.hit}　写入 {price.write}{price.cache_ttl ? '（5 分钟）' : ''}　输出 {price.output}</p>
    <p>{price.tier}　低峰系数 {price.off_peak_factor}　{beijingTime(price.effective_at).replace('T', ' ')} 生效（北京）</p>
    <p>折合人民币 × {price.fx_to_cny}　{price.fx_date}　{price.fx_basis}</p>
  </div>
}

// Money arrives as decimal text with up to nine fractional places. Keep even
// sub-cent reservations exact when displaying the shared available balance.
function nanos(value: string) {
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole + fraction.padEnd(9, '0'))
}

export function available(ledger: Ledger) {
  if (ledger.enough !== undefined) return ledger.enough ? '充足' : '不足'
  const left = nanos(ledger.monthly_cny) - nanos(ledger.used) - nanos(ledger.held)
  if (left <= 0n) return '0'
  const digits = String(left).padStart(10, '0')
  return (digits.slice(0, -9) + '.' + digits.slice(-9)).replace(/\.?0+$/, '')
}

export function Monthly({ ledger }: { ledger: Ledger }) {
  const { t } = useLanguage()
  if (ledger.enough !== undefined) return <span>{ledger.enough ? t('额度充足', 'Sufficient budget') : t('额度不足', 'Insufficient budget')}</span>
  return <>
    <div className="spread">
      <h2>{t('工作区共用额度', 'Shared workspace budget')}</h2>
      <small className="muted">{t('北京时间', 'Beijing time')}　{ledger.month}</small>
    </div>
    <div className="amounts">
      <div>{t('月额度', 'Monthly budget')}<strong>¥{ledger.monthly_cny}</strong></div>
      <div>{t('已用', 'Spent')}<strong>¥{ledger.used}</strong></div>
      <div>{t('未结预留', 'Reserved')}<strong>¥{ledger.held}</strong></div>
      <div>{t('可用', 'Available')}<strong className="accent">¥{available(ledger)}</strong></div>
    </div>
    <small className="muted">{t('所有作品和连接测试共享。未结预留跨月仍占额度，核清后计回原月。', 'Shared across stories and connection tests. Unsettled reservations carry over and count against the original month once settled.')}</small>
  </>
}
