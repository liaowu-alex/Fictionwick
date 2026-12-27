import { archiveSync } from '../../stores/archives'
import { decodeBatch, savedBatches } from './archiveBatch'
import { useLanguage } from '../../i18n'
import type { Project } from '../../types/workspace'
import { useProposalArchive } from './proposalNotes'
import { BatchReceipt } from './ProposalPassages'

export function ProposalArchive({ project }: { project: Project }) {
  const { t } = useLanguage()
  const { value: local } = useProposalArchive(project.id)
  const value = archiveSync ? [] : [...local]
  if (archiveSync) {
    for (const candidate of project.candidates) {
      if (!['accepted', 'rejected'].includes(candidate.status)) continue
      const batches = savedBatches(project.id, candidate.id, candidate.revision_id).map(entry => decodeBatch(entry.value))
      if (batches.length) value.push({ candidate: candidate.id, revision: candidate.revision_id,
        outcome: candidate.status === 'accepted' ? 'accept' : 'reject', batches })
    }
  }
  if (!value.length) return null
  return <section className="proposalNotes proposalArchive" aria-label={t('候选稿批注记录', 'Proposal history')}>
    {value.map(item => <div key={item.candidate + ':' + item.revision}>
      <h3>{item.outcome === 'accept' ? t('候选稿 · 已采纳', 'Proposal · Accepted') : t('候选稿 · 已退回', 'Proposal · Returned')}</h3>
      {item.batches.map((batch, i) => <BatchReceipt project={project.id} key={i} batch={batch} number={i + 1} />)}
    </div>)}
  </section>
}
