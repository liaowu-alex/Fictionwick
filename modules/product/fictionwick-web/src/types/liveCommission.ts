import type { FillRequest, Job, RevisionApproval } from './jobs'
import type { Project } from './workspace'

export type CommissionTerms = NonNullable<FillRequest['live']> & {
  model: 'deepseek-flash'
  check_cny: string
}

export type LiveCommission = { reason: string | null } & (
  | { state: 'demo' | 'blocked'; model: null; config_version: null; cap_cny: null; check_cny: null; project_id: null; job_id: null }
  | CommissionTerms & { state: 'available'; project_id: null; job_id: null }
  | CommissionTerms & { state: 'bound'; project_id: string; job_id: string }
)

export const commissionedGoal = 10000
export const commissionScope = ['idea', 'draft', 'decisions', 'reactions']

export function matchesCommission(text: string) {
  const brief = text.replace(/\s/g, '')
  const lengths = brief.match(/(?:[一二三四五六七八九十百千万两零〇\d]+(?:[.,]\d+)?[千万]?)(?:左右)?字/g)
  return !!lengths?.length && lengths.every(length => /^(?:一万|1万|10000|10,000)(?:左右)?字$/.test(length)) &&
    ['现实', '情感', '轻悬疑', '短篇'].every(term => brief.includes(term)) &&
    !/英文|英语|科幻|玄幻|长篇|中篇/.test(brief)
}

export function emptyCommissionBook(project: Project, input: string) {
  const { revision } = project
  return !project.readonly && project.idea === input && project.goal === commissionedGoal &&
    revision.initial_placeholder && revision.chapters.length === 1 && !revision.chapters[0].body.trim() &&
    !revision.parent_id && project.history.length === 1 && project.history[0] === revision.id &&
    ![project.plans, project.decisions, project.messages, project.sources, project.cards, project.research,
      project.names, project.permits, project.candidates, project.reports, project.holds, project.milestones,
      project.observations, project.publications, project.suggestions, revision.memories].some(rows => rows?.length)
}

// Snapshots from earlier drafting and review rounds remain readable. Only
// the reviewed revision chosen by the task can be offered for adoption.
export function commissionedCandidate(project: Project, job?: Job) {
  if (!job || job.mode !== 'live' || job.scope !== 'full' || job.status !== 'ready' ||
      job.project_id !== project.id || !job.best_id || job.missing.length) return
  if (hasRevision(job)) {
    const chapterRefs = job.results.filter(r => r.kind === 'revision_chapter')
    const last = chapterRefs.at(-1)?.revision_id
    const report = project.reports.find(r => r.revision_id === last && r.status === 'complete')
    if (!last || job.totals.unknown || Number(job.totals.reserved) ||
        chapterRefs.length !== job.chapter_ids.length || chapterRefs.some((r, i) => r.id !== job.chapter_ids[i]) ||
        !project.candidates.some(c => c.id === job.best_id && c.revision_id === last) ||
        !report?.judgment || report.readers.length !== 2 ||
        new Set(report.readers.map(reader => reader.preference.trim())).size !== 2 ||
        !job.chapter_ids.every(id => report.readers.every(reader => report.responses.some(
          reaction => reaction.chapter_id === id && reaction.reader_id === reader.id)))) return
  }
  return project.candidates.find(c => c.job_id === job.id && c.id === job.best_id &&
    c.status === 'ready' && c.scope === 'full' && project.reports.some(report =>
      report.status === 'complete' && report.revision_id === c.revision_id))
}

export function hasRevision(job: Job) {
  return job.mode === 'live' && job.scope === 'full' && job.results.some(r =>
    r.kind === 'revision_origin' || r.kind === 'revision_chapter' || r.kind === 'revision_offer')
}

// Job references identify immutable snapshots. Neither a recent draft nor
// a report by itself authorizes another charge.
export function revisionVersions(project: Project, job?: Job) {
  if (!job || job.project_id !== project.id || !hasRevision(job)) return
  const origins = job.results.filter(r => r.kind === 'revision_origin')
  if (origins.length !== 1 || !origins[0].revision_id) return
  const source = origins[0]
  const versions = project.candidates.filter(c => c.job_id === job.id && c.scope === 'full')
  const origin = versions.find(c => c.id === source.id && c.revision_id === source.revision_id)
  if (!origin) return
  const chapters = job.results.filter(r => r.kind === 'revision_chapter')
  const revised = chapters.flatMap(ref => versions.filter(c => c.revision_id === ref.revision_id &&
    job.results.some(r => r.kind === 'candidate' && r.id === c.id && r.revision_id === c.revision_id)))
  const previous = job.results.filter(r => r.kind === 'candidate' &&
    !chapters.some(chapter => chapter.revision_id === r.revision_id))
  const originalIndex = previous.findIndex(r => r.id === origin.id && r.revision_id === origin.revision_id)
  const trialRef = originalIndex >= 0 ? previous.slice(originalIndex + 1).at(-1) : undefined
  const trial = versions.find(c => c.id === trialRef?.id && c.revision_id === trialRef.revision_id)
  const latest = revised.at(-1) ?? origin
  const offers = job.results.filter(r => r.kind === 'revision_offer')
  const offer = offers.length === 1 && offers[0].id && offers[0].revision_id &&
    offers[0].summary && trial && revised.length === chapters.length &&
    chapters.every((c, index) => c.id === job.chapter_ids[index]) ? offers[0] : undefined
  return { source, origin, trial, chapters, revised, latest, offer }
}

export function revisionApproval(job: Job): RevisionApproval | undefined {
  if (!hasRevision(job) || job.pending_approval || job.best_id) return
  const origins = job.results.filter(r => r.kind === 'revision_origin')
  const offers = job.results.filter(r => r.kind === 'revision_offer')
  if (origins.length !== 1 || !origins[0].id || !origins[0].revision_id ||
      offers.length !== 1 || !offers[0].id || !offers[0].revision_id) return
  return { operation: 'revise_once', pending_id: offers[0].id, candidate_id: origins[0].id,
    target_id: offers[0].revision_id, continue_run: true }
}

export function nano(value: string) {
  const [integer, decimal = ''] = value.split('.')
  return BigInt(integer + decimal.padEnd(9, '0'))
}

export function cny(amount: bigint) {
  const digits = amount.toString().padStart(10, '0')
  return (digits.slice(0, -9) + '.' + digits.slice(-9)).replace(/\.?0+$/, '')
}

export function remainingCommission(terms: CommissionTerms, job: Job) {
  const left = nano(terms.cap_cny) - nano(job.totals.effective) - nano(job.totals.reserved) - nano(terms.check_cny)
  return left < 0n ? 0n : left
}

export function hasCommissionBudget(terms: CommissionTerms, job: Job) {
  return remainingCommission(terms, job) > 0n
}
