import type { Job, JobPage } from './jobs'
import type { DataRole } from './batches'

export const roles = {
  director: '总监', research: '研究', planner: '策划', writer: '写作',
  reader: '读者', critic: '审稿', editor: '编辑', test: '连接测试',
}
export type Role = keyof typeof roles
export type BillingRole = Role | DataRole
export type CreativeRole = Exclude<Role, 'reader' | 'test'>
export const creativeRoles: CreativeRole[] = ['director', 'research', 'planner', 'writer', 'critic', 'editor']

export interface Price {
  model_id: string
  currency: string
  input: string
  hit: string
  write: string
  output: string
  off_peak_factor: string
  effective_at: string
  tier: string
  fx_to_cny: string
  fx_date: string
  fx_basis: string
  cache_ttl?: '5m'
}

export interface ReaderProfile {
  id: string
  model_id: string
  preference: string
}

export interface ModelView {
  id: string
  provider: string
  model: string
  configured: boolean
  priced: boolean
  config_version: number
  routes: Exclude<Role, 'test'>[]
  readers: ReaderProfile[]
  price: Price | null
}

export type ModelChange =
  | { kind: 'route'; role: CreativeRole; model_id: string }
  | { kind: 'route'; role: 'reader'; model_id: string; reader_id: string; preference: string }
  | { kind: 'price'; price: Price }
  | { kind: 'credential'; model_id: string; secret: string }
  | { kind: 'remove_credential'; model_id: string }
  | { kind: 'budget'; monthly_cny: string }
  | { kind: 'reconcile'; call_id: string; actual_cny: string; basis: string }

export interface ConfigReceipt {
  config_version: number
  restart_required: boolean
  call_id: string | null
}

interface Usage {
  input: number | null
  hit: number | null
  written: number | null
  output: number | null
  visible?: number | null
  thinking?: number | null
  reported_total?: number | null
}

interface FullCall {
  id: string
  request_id: string
  project_id: string | null
  job_id: string | null
  chapter_id: string | null
  step_id: string
  reader_id: string | null
  role: BillingRole
  stage: string
  provider: string
  model_id: string
  reported_model: string | null
  remote_id: string | null
  mode: 'demo' | 'live'
  at: string
  duration_ms: number
  status: 'blocked' | 'reserved' | 'dispatching' | 'sent' | 'estimated' | 'unknown' | 'verified' | 'demo'
  price: Price | null
  usage: Usage | null
  estimate_native: string | null
  estimate: string | null
  actual: string | null
  reserved: string
  error_code: string | null
}

// API-006 has two narrower projections. Missing fields remain absent.
type Without<T, K extends keyof T> = Omit<T, K> & { [P in K]?: never }
type OwnCall = Without<FullCall, 'reported_model' | 'remote_id' | 'price' | 'estimate_native'>
type AuditCall = Without<FullCall, 'project_id' | 'job_id' | 'request_id' | 'chapter_id' |
  'step_id' | 'reader_id' | 'stage' | 'duration_ms' | 'error_code' | 'reported_model' | 'remote_id'>
export type Call = FullCall | OwnCall | AuditCall

export type CallQuery = Partial<Record<
  'job_id' | 'project_id' | 'model_id' | 'reader_id' | 'request_id' | 'call_id' | 'from' | 'to', string
>> & { role?: BillingRole; page?: number; page_size?: number; token_summary?: boolean }

export interface TokenCounts {
  calls: number
  reported: number
  unreported: number
  input: number | null
  output: number | null
  total: number | null
}

type TokenSummary = Record<'live' | 'demo', TokenCounts>

export interface SharedLedger {
  tokens?: TokenSummary
  enough?: never
  month: string
  monthly_cny: string
  used: string
  held: string
  summary: Job['totals']
  items: Call[]
  pagination: JobPage['pagination']
}

export type Ledger = SharedLedger | {
  tokens?: TokenSummary
  enough: boolean
  items: OwnCall[]
  summary: Job['totals']
  pagination: JobPage['pagination']
  month?: never
  monthly_cny?: never
  used?: never
  held?: never
}
