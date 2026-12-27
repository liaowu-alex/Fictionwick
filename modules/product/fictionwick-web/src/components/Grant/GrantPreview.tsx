import { useLanguage } from '../../i18n'
import { scoped } from '../../stores/access'
import { useCalls } from '../../hooks/useCalls'
import { useWorkspace } from '../../stores/workspace'
import { modelName, ModelStatus, Monthly, ReadError } from '../Shell/Billing'

export function GrantPreview() {
  const { t } = useLanguage()
  const { data: { models }, commission } = useWorkspace()
  const { data, error, reload } = useCalls()
  const director = models.find(m => m.routes.includes('director'))
  const planner = models.find(m => m.routes.includes('planner'))
  if (scoped) return <section className="scroll grantInfo stack compact" aria-label={t('授权前核对', 'Review permissions')}>
    <h3>{t('发送范围与费用', 'What gets sent and what it costs')}</h3>
    <p>{t('本机演示只处理本作内容，不外发、不扣费。', 'This local demo only uses this work. Nothing is sent externally and there is no charge.')}</p>
    {commission?.info?.state === 'available' && <p>{t('新作选择全权委托后，可另行核对真实调用的发送范围和费用。', 'For a new story, choose full delegation to review live sharing and charges separately.')}</p>}
    {director && <p>{t('总监', 'Director')}　{director.model}</p>}
    {planner && <p>{t('策划', 'Planning')}　{planner.model}</p>}
  </section>
  return <section className="scroll grantInfo stack compact" aria-label={t('授权前核对', 'Review permissions')}>
    <h3>{t('发送范围与费用', 'What gets sent and what it costs')}</h3>
    <p>{t('当前发送和整理构思均为本机演示，不外发、不扣费。', 'Chat and outlining run locally in this demo. Nothing is sent externally and there is no charge.')}</p>
    <p>{t('真实讨论只发送本次想法与作者决定。整理构思还需策划参与，试读另行授权正文范围。各步调用分别可能计费。', 'Live chat sends only your current idea and author decisions. Outlining also involves the planner. Test reading requires separate permission for the selected text. Each step may incur charges.')}</p>
    {director && <div>{t('总监', 'Director')}　{modelName(director)}　<ModelStatus model={director} /></div>}
    {planner && <div>{t('策划', 'Planning')}　{modelName(planner)}　<ModelStatus model={planner} /></div>}
    {models.flatMap(m => m.readers.map(r => <div key={r.id}>
      {t('读者', 'Reader')} {r.id}　{r.preference}　{modelName(m)}　<ModelStatus model={m} />
    </div>))}
    {data ? <Monthly ledger={data} /> : error
      ? <ReadError error={error} retry={reload} /> : <span className="loading">{t('正在核对共用额度…', 'Checking the shared budget…')}</span>}
    <p>{t('真实委托须逐项确认单项上限。单项和共用额度中任一不足就停止。关页后仍继续执行并可能收费，需主动暂停或结束。', 'Confirm a limit for each live task. Work stops if either the task or shared budget is insufficient. Tasks continue after you close the page and may incur charges until you pause or stop them.')}</p>
  </section>
}
