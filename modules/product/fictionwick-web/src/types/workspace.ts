import type { Note, Permit, ResearchRecord, SourceChange, SourceView } from './sources'
import type { Publication, Observation, Suggestion, FeedbackChange } from './feedback'
import type { Assessment, Review } from './review'
import type { ModelView, ReaderProfile } from './billing'

export type BookState = 'active' | 'hidden' | 'archived'

export interface Book {
  id: string
  title: string
  updated_at: string
  state?: BookState
  busy?: boolean
  last_delivery_id?: string | null
  last_delivery_scope?: 'discuss' | 'plan' | 'chapter' | 'edit' | 'review' | 'full' | 'fill' | null
  action_job_id?: string | null
  action_status?: 'waiting' | 'paused' | 'failed' | null
  current_chars?: number
  has_final?: boolean
}

export interface Decision {
  id: string
  content: string
  source: EvidenceRef
  scope: 'project' | 'task'
  job_id: string | null
  locked: boolean
  active: boolean
}

export interface Attachment {
  id: string
  name: string
  size: number
  mime: string
}

export interface Message {
  attachments?: Attachment[]
  id: string
  session_id: string
  author: 'author' | 'director'
  text: string
  at: string
}

export interface Plan {
  stale?: boolean
  id: string
  characters: string[]
  conflict: string
  choices: string[]
  emotion: string[]
  foreshadowing: string[]
  ending: string
  outline: { title: string; goal: string; turn: string; bridge?: string }[]
  styles: { id: string; name: string; sample: string; reason: string }[]
  paywall: {
    mode: 'free' | 'fixed_order' | 'follow_chapter'
    first_paid?: number
    free_end_id?: string
    promise?: string
    payoff?: string
    event_id?: string
  }
  confirmed: boolean
  style_ids: string[]
  custom_style?: string
  recommendations: { job_id: string; style_id: string; reason: string }[]
}

export interface Candidate {
  parent_candidate_id?: string
  source_review_id?: string
  edit_span?: Span
  scope?: 'full' | null
  id: string
  job_id: string
  branch_id: string
  base_id: string
  revision_id: string
  status: 'ready' | 'accepted' | 'rejected' | 'needs_revision'
  changes: EvidenceRef[]
  span?: Span
}

export interface Chapter {
  id: string
  title: string
  body: string
}

export interface Span {
  revision_id: string
  chapter_id: string
  start: number
  end: number
  text: string
}

export interface EvidenceRef {
  kind: string
  source_id: string
  version_id: string
  span?: Span
}

export const memoryKinds = ['叙事事实', '角色知情', '角色误信', '读者已知', '待收伏笔', '伏笔兑现'] as const

export interface Memory {
  id: string
  revision_id: string
  kind: typeof memoryKinds[number]
  holder?: string
  claim: string
  evidence: EvidenceRef[]
  from_chapter_id: string
  to_chapter_id?: string
  status: string
  depends_on: string[]
}

export interface Revision {
  id: string
  project_id: string
  parent_id: string | null
  chapters: Chapter[]
  initial_placeholder: boolean
  paywall: Plan['paywall']
  memories: Memory[]
  created_at: string
}

export interface Hold {
  target_id: string
  reason: 'reselect' | 'recheck'
  review_id?: string
  candidate_id?: string
  revision_id?: string
  affected?: Span[]
  assessment?: Assessment
}

export interface Milestone {
  revision_id: string
  stage: 'draft' | 'edit' | 'final'
  name: string
}

export interface Project extends Book {
  names?: string[]
  holds?: Hold[]
  publications: Publication[]
  observations: Observation[]
  suggestions: Suggestion[]
  genre?: string
  platform?: string
  idea: string
  goal: number
  readonly: boolean
  messages: Message[]
  decisions: Decision[]
  plans: Plan[]
  revision: Revision
  history: string[]
  milestones?: Milestone[]
  candidates: Candidate[]
  reports: Review[]
  sources: SourceView[]
  cards: (Note & { preview_start?: number })[]
  permits: Permit[]
  research: ResearchRecord[]
}

export interface AuthorWorkspace extends Omit<Workspace, 'models' | 'config_version'> {
  reader_options: ReaderProfile[]
  route_version: number
  routes: { role: ModelView['routes'][number]; model_id: string; model_label: string }[]
}

export interface Workspace {
  reader_options?: ReaderProfile[]
  version: number
  books: Book[]
  project: Project | null
  config_version: number
  models: ModelView[]
  active_job_id: string | null
}

export type Change =
  | FeedbackChange
  | SourceChange
  | { kind: 'create'; title: string; idea: string; goal?: number; chapters?: { title: string; body: string }[] }
  | { kind: 'session' }
  | { kind: 'shelf'; state: BookState; expected: BookState }
  | { kind: 'milestone'; revision_id: string; stage: Milestone['stage']; name?: string; remove?: boolean }
  | { kind: 'settings'; goal?: number; genre?: string; platform?: string; paywall?: Plan['paywall'] }
  | { kind: 'approve_plan'; plan_id: string; style_ids: string[]; custom_style?: string }
  | { kind: 'reject'; candidate_id: string; annotation_versions?: Record<string, number>; keep_unsent?: boolean }
  | { kind: 'accept'; candidate_id: string; candidate_revision_id?: string; annotation_versions?: Record<string, number>; keep_unsent?: boolean
      edits?: { chapter_id: string; title: string; body: string }[] }
  | { kind: 'accept_group'; candidate_ids: string[] }
  | { kind: 'decision'; action: 'set' | 'revoke'; decision_id?: string; content: string; locked?: boolean; message_id?: string }
  | { kind: 'unlock'; decision_id: string }
  | { kind: 'mark'; span: Span; content: string; type: Memory['kind'] }
  | { kind: 'insert'; after_id: string | null; title: string }
  | { kind: 'reorder'; chapter_ids: string[] }
  | { kind: 'restore'; revision_id: string; chapter_id?: string }
  | { kind: 'save_chapter'; chapter: Chapter }
  | { kind: 'adopt_chapters'; batch_id: string; batch_version: number; chapter_ids: string[]; base_revision_id: string }

export interface Receipt {
  version: number
  revision_id: string | null
  changed: boolean
  analysis_job_id: string | null
}
