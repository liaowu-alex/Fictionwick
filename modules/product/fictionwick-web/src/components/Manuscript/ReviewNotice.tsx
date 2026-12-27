import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import { RiAlertLine } from '@remixicon/react'
import type { Project } from '../../types/workspace'
import { useTools } from '../../router/useTools'

export function ReviewNotice({ project, detail = false }: { project: Project; detail?: boolean }) {
  const { t } = useLanguage()
  const { visit } = useTools()
  const { chapters, memories } = project.revision
  const pending = new Set(memories.filter(m => m.status === 'pending').map(m => m.from_chapter_id))
  const first = chapters.findIndex(c => pending.has(c.id))
  const stale = project.reports.filter(report => report.status === 'stale')
  const locks = project.decisions.filter(d => d.active && d.locked && d.scope === 'project')
  const checkLocks = locks.length > 0 && chapters.some(c => c.body.trim())
  if (!checkLocks && !pending.size && !stale.length) return null
  return <div className="reviewNotice small">
    <div className="spread">
      <strong><RiAlertLine /> {checkLocks ? t('请核对正文与锁定约定是否冲突', 'Check the text against your locked decisions') :
        pending.size ? t('旧依据已停用，后文待复核', 'Source withdrawn. Later chapters need review.') : t('旧报告已过期', 'Outdated report')}</strong>
      {!detail && <Button onClick={() => visit('memory')}>{t('查看影响', 'View impact')}</Button>}
    </div>
    {detail && <>
      {checkLocks && <p>{t('需核对的约定', 'Decisions to check')}　{locks.map(d => '「' + d.content + '」').join(t('、', ', '))}</p>}
      {pending.size > 0 && <p>{t('旧依据已停用。受影响的章节待复核', 'Source withdrawn. Chapters to check')}　{chapters.slice(Math.max(first, 0))
        .map((c, index) => t('第 ', 'Chapter ') + (Math.max(first, 0) + index + 1) + t(' 章「', ' “') + c.title + t('」', '”')).join(t('、', ', '))}</p>}
      {stale.map(report => <p key={report.id}>
        {project.history.includes(report.revision_id)
          ? t(`第 ${project.history.indexOf(report.revision_id) + 1} 版`, `Version ${project.history.indexOf(report.revision_id) + 1}`) : t('候选稿', 'Candidate')}{t('试读报告已过期，仅供对照。', ' reading report is outdated. For comparison only.')}
      </p>)}
      {checkLocks && <p>{t('有冲突时，受影响的自动续写与交付暂停。可继续手改、导出，或先解锁再订正约定。', 'Conflicts pause affected writing and delivery. You can still edit, export, or unlock and update your decisions.')}</p>}
      {pending.size > 0 && <p>{t('可在正文圈选原句，授权改写并复核。保存时未自动外发。', 'Select a passage to authorize rewriting and review. Saving did not send text externally.')}</p>}
    </>}
  </div>
}
