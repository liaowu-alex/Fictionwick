import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { studioPath } from '../../stores/entrance'
import { RiArrowRightUpLine, RiRefreshLine } from '@remixicon/react'
import { Button, Disclosure, Select, Summary } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useCalls } from '../../hooks/useCalls'
import { useLanguage } from '../../i18n'
import { readWorkspace } from '../../services/workspaces'
import { scoped } from '../../stores/access'
import { tasks } from '../../types/batches'
import { roles, type BillingRole, type Call, type CallQuery, type Ledger, type TokenCounts } from '../../types/billing'
import './usageSettings.css'

const roleNames = { ...roles, ...tasks }
const englishRoles: Record<BillingRole, string> = {
  director: 'Director', research: 'Research', planner: 'Planning', writer: 'Writing', reader: 'Reading',
  critic: 'Review', editor: 'Editing', test: 'Connection test', data: 'Analysis', verifier: 'Verification',
}
const states: Record<Call['status'], [string, string]> = {
  demo: ['演示 · 不扣费', 'Demo · no charge'], blocked: ['未发出', 'Not sent'],
  reserved: ['尚未发送', 'Reserved'], dispatching: ['正在发送', 'Sending'],
  sent: ['等待结算', 'Awaiting report'], estimated: ['估算', 'Estimated'],
  verified: ['已核实', 'Verified'], unknown: ['待核实', 'Unverified'],
}

type Labels = { stories: Map<string, string>; models: Map<string, string> }
const format = (n?: number | null) => n == null ? '—' : n.toLocaleString('en-US')
const beijing = (time: number) => new Date(time + 8 * 3600000).toISOString()
const firstDay = (month: string) => month + '-01T00:00:00+08:00'

function shiftMonth(month: string, offset: number) {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7)
}

function UsageTotals({ ledger, value }: { ledger: Ledger; value: TokenCounts }) {
  const { t } = useLanguage()
  const { summary, tokens } = ledger
  const demo = tokens?.demo
  const missing = value.unreported > 0
  const pending = summary.unknown > 0 || Number(summary.reserved) > 0
  return <section className="usageTotals">
    <dl>
      <div><dt>{missing ? t('已知真实用量', 'Known live tokens') : t('真实 Token 用量', 'Live tokens')}</dt>
        <dd>{format(value.total)}</dd></div>
      <div><dt>{t('真实调用', 'Live calls')}</dt><dd>{format(value.calls)}</dd></div>
      <div><dt>{pending ? t('已知费用', 'Known cost') : t('已计费用', 'Total cost')}</dt>
        <dd>{pending && Number(summary.effective) === 0 ? '—' : '¥' + summary.effective}</dd></div>
    </dl>
    {value.total != null && value.total > 0 && <div className="usageRatio" aria-hidden="true">
      <i style={{ width: ((value.input ?? 0) / value.total * 100) + '%' }} />
    </div>}
    <div className="usageBreakdown">
      <span>{t('输入', 'Input')} {format(value.input)}</span>
      <span>{t('输出', 'Output')} {format(value.output)}</span>
    </div>
    {missing && <p>{t('有 ', '')}{format(value.unreported)}{t(' 次用量未核实，暂不计入 Token 总量。', ' calls with missing or inconsistent usage excluded from token totals.')}</p>}
    {value.calls > 0 && <p>{t('已计费用优先采用核实金额，其余按可用估价计。', 'Verified charges take precedence over available estimates.')}</p>}
    {pending && <p>{t('预留', 'Reserved')} ¥{summary.reserved} · {t('费用待核', 'Unverified charges')} {summary.unknown}</p>}
    {demo && demo.calls > 0 && <p className="usageDemo">
      {t('演示调用', 'Demo calls')} {format(demo.calls)}
      {demo.total != null && <> · {t('已知模拟用量', 'Known demo usage')} {format(demo.total)} Token</>}
      {demo.unreported > 0 && <> · {format(demo.unreported)} {t('次未报告用量', 'without usage data')}</>}
      {' · '}{t('不扣费', 'No charge')}
    </p>}
  </section>
}

function CallDetails({ call, labels }: { call: Call; labels: Labels }) {
  const { t } = useLanguage()
  const u = call.usage
  const instant = beijing(Date.parse(call.at)).slice(5, 19).replace('T', ' ')
  const model = call.model_id === 'demo' ? t('本机演示', 'Local demo') : labels.models.get(call.model_id) ?? call.model_id
  const story = call.project_id ? (labels.stories.get(call.project_id) ?? t('未命名作品', 'Untitled story')) : ''
  const charge = call.mode === 'demo' || call.status === 'blocked' ? '0' : call.actual ?? call.estimate
  const total = u?.input != null && u.output != null ? u.input + u.output : null
  const known = u?.reported_total == null || u.reported_total === total
  return <Disclosure className="usageCall">
    <Summary>
      <span className="usageName">
        <b>{t(roleNames[call.role], englishRoles[call.role])}</b>
        <span className="cut" title={story || model}>{story || model}</span>
      </span>
      <span className="usageDate"><time dateTime={call.at}>{instant.slice(0, -3)}</time></span>
      <span>{t(...states[call.status])}</span>
      <Chevron />
    </Summary>
    <dl>
      <div><dt>{t('模型', 'Model')}</dt><dd>{model}</dd></div>
      <div><dt>{t('耗时', 'Duration')}</dt><dd>{call.duration_ms == null ? '—' : format(call.duration_ms) + ' ms'}</dd></div>
      <div><dt>{t('Token 总量', 'Total tokens')}</dt><dd>{format(known ? total : null)}</dd></div>
      <div><dt>{t('输入 / 输出', 'In / out')}</dt><dd>{format(u?.input)} / {format(u?.output)}</dd></div>
      <div><dt>{t('缓存命中 / 写入', 'Cache hits / writes')}</dt><dd>{format(u?.hit)} / {format(u?.written)}</dd></div>
      <div><dt>{t('思考 Token', 'Reasoning tokens')}</dt><dd>{format(u?.thinking)}</dd></div>
      <div><dt>{t('费用', 'Cost')}</dt><dd>{charge == null ? '—' : '¥' + charge}</dd></div>
      <div><dt>{t('预留', 'Reserved')}</dt><dd>¥{call.reserved}</dd></div>
    </dl>
  </Disclosure>
}

export function UsageSettings() {
  const { t, english } = useLanguage()
  const navigate = useNavigate()
  const { search } = useLocation()
  function openLedger() {
    const params = new URLSearchParams(search)
    const project_id = params.get('project_id')
    const query = new URLSearchParams({ view:'cost', ...(project_id && {project_id}) })
    navigate(studioPath + '?' + query)
  }
  const current = beijing(Date.now()).slice(0, 7)
  const [month, setMonth] = useState(current)
  const [filters, setFilters] = useState<CallQuery>({})
  const [labels, setLabels] = useState<Labels>({ stories: new Map(), models: new Map() })
  const [labelError, warn] = useState(false)
  const [attempt, retry] = useState(0)
  // The home page can open this panel without a mounted workspace.
  useEffect(() => {
    const controller = new AbortController()
    readWorkspace(undefined, undefined, controller.signal).then(({ books, models }) => {
      if (controller.signal.aborted) return
      setLabels({
        stories: new Map(books.map(b => [b.id, b.title])),
        models: new Map(models.map(m => [m.id, m.model])),
      })
      warn(false)
    }).catch(() => { if (!controller.signal.aborted) warn(true) })
    return () => controller.abort()
  }, [attempt])
  const query = useMemo<CallQuery>(() => ({
    token_summary: true, page_size: 8, ...filters,
    from: firstDay(month), to: firstDay(shiftMonth(month, 1)),
  }), [month, filters])
  const { data, error, reload } = useCalls(query)
  function filter(next: CallQuery) {
    setFilters({ ...filters, ...next, page: 1 })
  }
  function changeMonth(offset: number) {
    setMonth(shiftMonth(month, offset))
    filter({})
  }
  const busy = !data && !error
  return <div className="usageSettings">
    <div className="usageDates">
      <Button aria-label={t('上个月', 'Previous month')} onClick={() => changeMonth(-1)}><Chevron direction="left" /></Button>
      <strong>{new Date(month + '-01T00:00:00Z').toLocaleDateString(english ? 'en-US' : 'zh-CN',
        { year: 'numeric', month: 'long', timeZone: 'UTC' })}</strong>
      <Button aria-label={t('下个月', 'Next month')} disabled={month >= current} onClick={() => changeMonth(1)}><Chevron direction="right" /></Button>
      <Button aria-label={t('刷新用量', 'Refresh usage')} disabled={busy}
        onClick={() => { reload(); retry(n => n + 1) }}><RiRefreshLine /></Button>
    </div>
    <p className="usageScope">{scoped ? t('仅本人作品', 'Your stories only') : t('本机共享工作区', 'Shared local workspace')} · {t('按北京时间统计', 'Beijing time')}</p>
    <div className="usageFilters">
      <Select aria-label={t('筛选作品', 'Filter stories')} value={filters.project_id ?? ''}
        onChange={event => filter({ project_id: event.target.value || undefined })}>
        <option value="">{t('全部作品', 'All stories')}</option>
        {[...labels.stories].map(([id, title]) => <option key={id} value={id}>{title}</option>)}
      </Select>
      <Select aria-label={t('筛选模型', 'Filter models')} value={filters.model_id ?? ''}
        onChange={event => filter({ model_id: event.target.value || undefined })}>
        <option value="">{t('全部模型', 'All models')}</option>
        <option value="demo">{t('本机演示', 'Local demo')}</option>
        {[...labels.models].map(([id, title]) => <option key={id} value={id}>{title}</option>)}
      </Select>
      <Select aria-label={t('筛选用途', 'Filter activities')} value={filters.role ?? ''}
        onChange={event => filter({ role: (event.target.value || undefined) as BillingRole | undefined })}>
        <option value="">{t('全部用途', 'All activities')}</option>
        {(Object.keys(roleNames) as BillingRole[]).filter(key => !scoped || key !== 'test').map(key =>
          <option key={key} value={key}>{t(roleNames[key], englishRoles[key])}</option>)}
      </Select>
    </div>
    {labelError && <p role="alert">{t('作品和模型暂时无法读取，请刷新用量。', 'Unable to load stories and models. Refresh usage to retry.')}</p>}
    <div aria-live="polite">
      {busy && <p>{t('正在读取用量…', 'Loading usage…')}</p>}
      {error && <p role="alert">{error} <Button onClick={reload}>{t('重新加载', 'Retry')}</Button></p>}
      {data && <>
        {data.tokens ? <UsageTotals ledger={data} value={data.tokens.live} /> :
          <p>{t('当前服务未返回 Token 汇总，可展开下方明细查看。', 'Token totals are unavailable. Expand a call for details.')}</p>}
        <h3>{t('调用明细', 'Call history')} <small>{format(data.pagination.total_items)}</small>
          <Button onClick={openLedger}>{t('费用账本', 'Cost ledger')}<RiArrowRightUpLine aria-hidden /></Button>
        </h3>
        {data.items.map(call => <CallDetails key={call.id} call={call} labels={labels} />)}
        {!data.items.length && <p className="usageEmpty">{t('所选范围内还没有调用记录。', 'No calls match this selection.')}</p>}
        {data.pagination.total_pages > 1 && <div className="usagePages">
          <Button disabled={data.pagination.page <= 1}
            onClick={() => setFilters({ ...filters, page: data.pagination.page - 1 })}>{t('上一页', 'Previous')}</Button>
          <span>{data.pagination.page} / {data.pagination.total_pages}</span>
          <Button disabled={data.pagination.page >= data.pagination.total_pages}
            onClick={() => setFilters({ ...filters, page: data.pagination.page + 1 })}>{t('下一页', 'Next')}</Button>
        </div>}
      </>}
    </div>
  </div>
}
