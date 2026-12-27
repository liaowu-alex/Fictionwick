export type Scope = 'analysis' | 'discuss' | 'plan' | 'chapter' | 'edit' | 'review' | 'extract' | 'fill' | 'full'
export interface FillSelection {
  kind: 'selected' | 'all'
  chapter_ids: string[]
}
export interface FillRequest {
  fill_selection: FillSelection
  live?: { config_version: number; cap_cny: string }
}
export interface FullRequest {
  full: true
  methods: boolean
  config_version?: number
  redo_of?: string
  live?: FillRequest['live']
}
export interface Approval {
  pending_id: string
  candidate_id: string
  operation: 'add_chapter' | 'extend_local_edit'
  target_id: string
  continue_run: true
}
export type RevisionApproval = Omit<Approval, 'operation'> & { operation: 'revise_once' }
export type Status = 'running' | 'waiting' | 'paused' | 'failed' | 'cancelled' | 'ready' | 'completed'
export type Control = 'pause' | 'resume' | 'cancel'
export interface JobBrief {
  id: string
  project_id: string
  created_at: string
  finished_at?: string | null
  elapsed_ms: number
  mode: 'demo' | 'live'
  scope: Scope
  status: Status
  stage: string
  reason: string | null
}

export interface Job extends JobBrief {
  edit_instruction?: string | null
  chapter_ids: string[]
  done: string[]
  remaining: string[]
  length: number
  round: number
  best_id: string | null
  correction_used: boolean
  pending_approval: (Omit<Approval, 'continue_run'> & {
    job_id: string; epoch: number; impact: string; basis_hash: string; scope: 'full'
  }) | null
  edit_budgets: {
    chapter_id: string; original_revision_id: string; original_length: number; ratio: number
    covered: {start: number; end: number}[]; insertions: {anchor: number; peak: number}[]
  }[]
  missing: string[]
  results: { id: string; kind: string; revision_id: string | null; summary: string }[]
  call_count: number
  step_count: number
  totals: {
    estimated: string
    actual: string
    effective: string
    reserved: string
    demo: string
    unknown: number
  }
}

export interface Trace {
  run_id: string
  seq: number
  step: number
  node: string
  type: string
  summary: string
  data: { role?: string; stage?: string; call_id?: string; result_id?: string; warning_field?: string; chapter_number?: number | null }
}

export interface JobPage {
  items: JobBrief[]
  pagination: { page: number; page_size: number; total_items: number; total_pages: number }
}
export interface Progress {
  job: Job
  events: Trace[]
  next_after: number
  has_more: boolean
}
