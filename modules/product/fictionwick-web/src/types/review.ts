import type { ReaderProfile } from './billing'
import type { EvidenceRef, Span } from './workspace'

export interface Assessment {
  check_id: string
  prior_review_id: string
  candidate_id: string
  revision_id: string
  affected_issue_ids: string[]
  mode: 'reassess' | 'reread' | 'incomplete'
  estimate: string
  round: number
}

export interface CandidateRequest {
  candidate_action: { kind: 'dependency_review'; target_id: string }
    | { kind: 'edit_candidate'; candidate_id: string; review_id: string; span: Span; instruction: string }
    | { kind: 'refresh_assessment'; candidate_id: string; prior_review_id: string; check_id: string }
  config_version: number
}

export function duplicatePerspective(readers: ReaderProfile[]) {
  return readers.some((r, i) => readers.slice(0, i).some(other =>
    r.id === other.id || (r.model_id === other.model_id && r.preference.trim() === other.preference.trim())))
}

export interface ReviewRequest {
  config_version?: number
  revision_id: string
  endpoint_id: string
  reader_ids: string[]
  previous_review_id?: string
  redo_of?: string
}

export interface Reaction {
  reader_id: string
  chapter_id: string
  feeling: string
  question: string
  willing: boolean | null
  fulfillment?: string
  evidence: EvidenceRef[]
}

export interface Issue {
  id: string
  kind: '硬冲突' | '共鸣不足' | '偏好'
  impact: string
  proposal: string
  resolution: string
  evidence: EvidenceRef[]
}

export interface Review {
  source_review_id?: string
  check_id?: string
  id: string
  revision_id: string
  endpoint_id: string
  round: number
  status: 'complete' | 'partial' | 'stale'
  readers: ReaderProfile[]
  responses: Reaction[]
  issues: Issue[]
  judgment?: string
  previous_review_id?: string
  comparison?: {
    improved: boolean
    recommendation: 'previous' | 'current' | 'undetermined'
    reason: string
  }
}
