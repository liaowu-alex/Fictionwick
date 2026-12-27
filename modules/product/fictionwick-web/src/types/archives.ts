import type { Identity } from '../pages/Profile/Profile'
import type { Preferences } from '../pages/Profile/preferences'
import type { CustomSkill } from '../pages/Skills/skillCatalog'
import type { Inspiration } from '../stores/inspirations'
import type { Span } from './workspace'

export type FileRef = { attachment_id: string }
export type ArchiveRef = Omit<Inspiration, 'scope'> | FileRef
interface Opinion {
  mode: 'edit' | 'discuss'
  span: Span
  instruction: string
  refs: ArchiveRef[]
  reply?: string
  status: 'pending' | 'accepted' | 'rejected' | 'stale'
}
export interface Attempt extends Opinion {
  common_instruction: string
  common_refs: ArchiveRef[]
}
export interface Annotation extends Opinion {
  id: string
  order: number
  chosen?: string
  sent?: boolean
  history?: Attempt[]
}
export interface Batch {
  candidate_id?: string
  closed?: 'accepted' | 'rejected'
  revision_id: string
  chapters: { id: string; body: string }[]
  common_instruction: string
  common_refs: ArchiveRef[]
  items: Annotation[]
}
export interface ArchiveValues {
  profile: Identity
  preferences: Preferences
  skill: Omit<CustomSkill, 'id'>
  inspiration: Pick<Inspiration, 'tags' | 'summary' | 'text'>
  favorites: { ids: string[] }
  notes: { revision_id: string; text: string }
  annotations: Batch
}
export type Kind = keyof ArchiveValues
export type Archive<K extends Kind = Kind> = {
  archive_kind: K; project_id?: string | null; id: string; version: number; value: ArchiveValues[K]
}
export type SaveEntry = Omit<Archive, 'value'> & { request_id: string; value: ArchiveValues[Kind] | null }
