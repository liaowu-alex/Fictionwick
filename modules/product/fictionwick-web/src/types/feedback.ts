import type { FillRequest } from './jobs'
import type { Plan } from './workspace'

export interface Publication {
  id: string
  revision_id: string
  platform: string
  genre?: string
  paywall: Plan['paywall']
}
export type MetricName = 'readers' | 'completion_rate' | 'conversion_rate' | 'recharge' | 'retention_rate' | 'roi'
export interface Metric {
  name: MetricName
  unit: 'count' | 'percent' | 'ratio' | 'amount'
  value: string | null
  definition: string
  currency?: string
  denominator?: number
}

export interface Observation {
  id: string
  fingerprint: string
  publication_id: string
  period_start: string
  period_end: string
  metrics: Metric[]
  promotion?: string
  supersedes?: string
  reason?: string
}
export interface Suggestion {
  id: string
  observation_ids: string[]
  status: 'active' | 'adopted' | 'view_only' | 'vetoed' | 'stale'
  conditions: string
  observation: string
  explanation: string
  experiment: string
  counterexample: string
}

export type FeedbackChange =
  | { kind: 'veto'; suggestion_id: string }
  | ({ kind: 'publish' } & Omit<Publication, 'id'>)
  | { kind: 'observe'; observation: Omit<Observation, 'id' | 'fingerprint'> }

export interface AnalysisRequest {
  observation_id: string
  comparison?: {
    publication_id: string
    revision_id: string
    observation_id: string
    metric_names: MetricName[]
    materials: ('summary' | 'reactions')[]
  }[]
  redo_of?: string
  live?: FillRequest['live']
}
