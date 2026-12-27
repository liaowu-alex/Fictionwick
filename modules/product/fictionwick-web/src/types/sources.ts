export interface SourceInput {
  source_id?: string
  name: string
  format: 'txt' | 'md'
  text: string
  origin: string
  version: string
  use_allowed: boolean
  genre?: string
}

export interface SourceView {
  id: string
  name: string
  origin: string
  version: string
  use_allowed: boolean
  status: 'unlinked' | 'available' | 'revoked' | 'stale'
}

export interface Method {
  method: string
  conditions: string
  limits: string
}

export interface Note extends Method {
  id: string
  enabled: boolean
  source_id?: string
  version?: string
  evidence_id?: string
}

export interface Permit {
  id: string
  project_id: string
  source_id: string
  version: string
  model_id: string
  purpose: 'check' | 'extract'
  start: number
  end: number
  active: boolean
  duration: 'until_revoked_or_changed'
}

export interface ResearchRecord {
  job_id: string
  source_id: string | null
  version: string | null
  evidence_id: string | null
  purpose: 'plan' | 'write' | 'check' | 'extract'
  model_id: string | null
  call_id: string | null
  start: number | null
  end: number | null
  reason: string
  decision: 'use' | 'adapt' | 'discard' | 'skip'
  target_id: string | null
  card_id: string | null
  question: string | null
  gap: string | null
  permit_id: string | null
  delivered: Method | null
}

export type SourceChange =
  | { kind: 'import'; source: SourceInput }
  | { kind: 'note'; note: Note }
  | { kind: 'link'; card_id: string; enabled: boolean }
  | { kind: 'permit'; permit: Permit }
  | { kind: 'revoke'; kind_of_right: 'use'; source_id: string }
  | { kind: 'revoke'; kind_of_right: 'send'; source_id: string; permit_id: string }

export interface Story {
  id: string
  title: string
  genre: string
}
export interface Card extends Story {
  notes: { key: string; label: string; content: string; evidence: { id: string; start: number; end: number }[] }[]
}
export interface Search {
  total: number
  items: Story[]
}
export interface Excerpt {
  start: number
  end: number
  text: string
}
