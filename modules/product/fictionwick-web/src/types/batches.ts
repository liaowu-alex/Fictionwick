import type { Job, JobPage, Trace } from './jobs'
import type { Plan } from './workspace'

export const batchStates = {
  pending: '待核对', ready: '待确认', queued: '排队中', running: '处理中',
  paused: '已暂停', review: '待复核', sampling: '待抽查', usable: '本作可用',
  released: '已有发布', cancelled: '已结束', rejected: '已拒绝', blocked: '整批停用',
}
export const tasks = { data: '拆解', verifier: '独立复核' }
export type DataRole = keyof typeof tasks
export const purposes = {
  use: '使用权', inspect: '拆解许可', verify: '复核许可', check: '补查许可',
  abstract_send: '抽象手法外发许可', cross_use: '跨作许可',
}
export type InputItem = {
  origin: string
  version: string
  use: boolean
} & ({ format: 'txt' | 'md'; bytes_b64?: string } | { format: 'legacy'; index_ref: string; legacy_id: string })
export interface LegacyIndex { index_ref: string; label: string }
export interface LegacyEntry { index_ref: string; legacy_id: string; state: string }
export interface Origin {
  origin_id: string
  origin: string
  version: string
  unit_ids: string[]
  flags: string[]
}
export interface UnitRange {
  origin_id: string
  version: string
  unit_id: string
  start: number
  end: number
}
export interface Unit {
  unit_id: string
  label: 'explicit' | 'inferred'
  chapter_id: string | null
  range: UnitRange
}
export interface CheckRequest {
  work_ref: string
  origin_id: string
  version: string
  purpose: 'check'
  model_id: string
  range: UnitRange
}
export interface RightInput {
  origin_id: string
  version: string
  purpose: keyof typeof purposes
  ranges: UnitRange[]
  model_id?: string
  work_ref?: string
  recipient_id?: string
  expires_at?: string
}
export interface Right extends RightInput {
  right_id: string
  epoch: number
  active: boolean
}
export interface StepGrant {
  role: DataRole
  model_id: string
  purpose: 'inspect' | 'verify'
  ranges: UnitRange[]
  claim_ids: string[]
}
export interface BatchVersion {
  batch_id: string
  version: number
}
export interface Offer extends BatchVersion {
  offer_id: string
  steps: StepGrant[]
  estimates: string[]
  cap_cny: string
  mode: 'demo'
}
export interface BatchView extends BatchVersion {
  state: keyof typeof batchStates
  updated_at: string
  done: number
  remaining: number
  reason: string | null
}
export interface BatchList {
  items: BatchView[]
  pagination: JobPage['pagination']
}
export interface DataRun {
  run_id: string
  epoch: number
  limits: { calls: number; steps: number; segment_s: number; total_s: number; cap_cny: string }
  status: BatchView['state']
  call_count: number
  step_count: number
  elapsed_ms: number
  totals: Job['totals']
}
export interface Claim {
  claim_id: string
  revision: number
  kind: 'event' | 'knowledge' | 'belief' | 'emotion' | 'method' | 'hypothesis' | 'simulated_paywall'
  statement: string
  certainty: 'observed' | 'inferred' | 'hypothetical' | 'simulated'
  evidence: UnitRange[]
  method?: {
    name: string; how: string; why: string; conditions: string; limits: string; counterexample: string
    types: string[]; genre: string; stage: string; keywords: string[]
  }
}
export const verdicts = { full: '充分', partial: '部分成立', misaligned: '错位', invalid: '失效', unknown: '未核实' }
export const risks = { clear: '未见夹带', contained: '夹带待处理', breach: '越权或已泄露' }
export interface Finding {
  claim_id: string
  revision: number
  verdict: keyof typeof verdicts
  reason: string
  gap?: string
  repair?: string
  risk: keyof typeof risks
}
export interface ReviewPacket extends BatchVersion {
  assignment_id: string
  claim: Claim
  segments: BatchDetail['segments']
  expires_at: string
}
export interface Sample {
  claim_id: string
  revision: number
  types: string[]
  risk: string
  required: boolean
  state: 'pending' | 'passed' | 'held' | 'returned' | 'released'
}
export type ReviewAction =
  | { kind: 'assign'; claim_id: string; right_id: string }
  | { kind: 'report'; assignment_id: string; finding: Finding }
  | { kind: 'sample'; claim_id: string; result: 'pass' | 'misaligned' | 'return'; reason: string }
  | { kind: 'release'; claim_ids: string[] }
  | { kind: 'return' | 'disable'; claim_ids: string[]; reason: string }
  | { kind: 'reject' | 'incident'; reason: string }
export interface ReviewReceipt {
  version: number
  state: BatchView['state']
  changed: number
  assignment_id?: string
}
export interface RebuildItem {
  prior_item_id: string
  impact: 'clear' | 'affected' | 'unknown'
  reason: string
}
export interface ChapterDiff {
  chapter_id: string
  base_revision_id: string
  existing: string
  selected: string
  conflict: boolean
}
export type Recipient = 'director' | 'research' | 'planner' | 'writer'
export type ContinuationQuery = {
  roles: Recipient[]
  cap_cny: string
} & (
  | { purpose: 'chat' | 'plan' }
  | { purpose: 'write'; model_id: string; next_chapter_id: string }
  | { purpose: 'start_continuation'; model_id: string; plan_id: string; style_id: string; after_id: string }
)
export interface Continuation {
  continuation_id: string
  revision_id: string
  chapter_id: string | null
  purpose: ContinuationQuery['purpose']
  summary: string | null
  proposal?: {
    after_id: string; position: number; title: string; plan: Plan; style_id: string; summary_ranges: UnitRange[]
  }
  model_ids: string[]
  recipients: { role: Recipient; model_id: string; estimate: string }[]
  estimate: string
  cap_cny: string
}
export interface BatchDetail extends BatchView {
  diff: ChapterDiff[]
  continuation: Continuation | null
  origins: Origin[]
  units: Unit[]
  rights: Right[]
  offer: Offer | null
  run: DataRun | null
  claims: Claim[]
  findings: Finding[]
  segments: { range: UnitRange; label: Unit['label']; text: string }[]
  trace: Trace[]
  samples?: Sample[]
  incident_id?: string
  rebuild?: {
    prior_batch_id: string; prior_item_id: string; item_id: string
    mode: 'reuse' | 'reanalyse' | 'blocked'; reason_code: string
  }[]
  history: {
    version: number; position_id: string | null; operation: string; state: BatchView['state']
    reason_code: string; at: string; cost: string
  }[]
}
export type BatchEdit =
  | { kind: 'register'; items: InputItem[]; own?: true }
  | BatchVersion & (
    | { kind: 'replace'; origin_id: string; item: InputItem }
    | { kind: 'repair'; claim_id: string; statement: string; evidence: UnitRange[]; reason: string }
    | { kind: 'rebuild'; incident_id: string; remedy: string; confirmed: true; items: RebuildItem[] }
    | { kind: 'rights'; right: RightInput }
    | { kind: 'quote'; steps: StepGrant[]; cap_cny: string }
  )
export type BatchControl =
  | { action: 'start' | 'resume'; version: number; offer_id: string; confirm: true }
  | { action: 'pause' | 'cancel' }
  | { action: 'revoke'; right_id: string }
export type BatchReceipt = BatchVersion & { state: BatchView['state']; offer: Offer | null }
