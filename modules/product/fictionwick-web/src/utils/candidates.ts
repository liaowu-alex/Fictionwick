import type { Candidate } from '../types/workspace'

// Alternate phrasings remain available through their jobs. Once one is adopted,
// its siblings no longer need a prompt above every chapter in the manuscript.
export function deskCandidates(items: Candidate[], active: string | null) {
  const position = (item: Candidate) => item.span && !item.parent_candidate_id
    ? JSON.stringify([item.base_id, item.span.chapter_id, item.span.start, item.span.end]) : ''
  const chosen = new Set(items.filter(c => c.status === 'accepted').map(position).filter(Boolean))
  return items.filter(c => (c.status === 'ready' ||
    c.status === 'needs_revision' && (c.scope !== 'full' || c.job_id === active)) &&
    !chosen.has(position(c)))
}
