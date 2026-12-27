import type { Inspiration } from './inspirations'
import { scoped, soloPrefix } from './access'
import { signedAuthor } from '../pages/Access/authorSession'
import { notes } from '../utils/requests'
import type { Message, Project } from '../types/workspace'
import type { Attempt } from '../types/archives'

// The verbatim request belongs to the current tab's author. It is never a
// project preference, a model prompt, an instruction to retry, or a grant.
export function spokenOriginal(project: string, group: string, value?: string) {
  const name = 'spoken.' + group
  try {
    if (scoped) {
      const store = notes(project)
      if (value) store.set(name, value)
      return store.get(name)
    }
    const owner = signedAuthor()
    if (!owner) return
    const key = soloPrefix + '.spoken.' + JSON.stringify([owner, project, group])
    if (value) sessionStorage.setItem(key, value)
    return sessionStorage.getItem(key) ?? undefined
  } catch { return }
}

export type SentItem = {
  id: string; ordinal: number; mode: 'edit' | 'discuss'; notes: string[]; excerpt: string
  chosen?: string; error?: string
  attempts?: Attempt[]
  status?: 'answered' | 'applied' | 'kept' | 'changed'
  retry?: { text: string; references: Inspiration[] }
}
export type SentBatch = { project: string; group: string; spoken?: string; items: SentItem[]; refs?: Reference[] }

// Link existing job receipts and their start times, never store prose or instructions. These pointers
// can reopen a read-only result, never submit a new request or grant consent.
export type Reference = { startedAt?: string; discussion?: boolean; question?: string; group: string; pin: string; job: string; message: string; ordinal?: number }
// Older receipts always included the question for a discussion.
export const isDiscussion = (ref: Reference) => ref.discussion === true || !!ref.question
const key = 'edit-receipts'
export function receipts(projectId: string): Reference[] {
  try {
    const values = JSON.parse(notes(projectId).get(key) || '[]')
    return values.filter((r: Reference) => r && [r.group,r.pin,r.job,r.message].every(v => typeof v === 'string'))
  } catch { return [] }
}

export function rememberReply(projectId: string, ref: Reference) {
  const others = receipts(projectId).filter(r => r.job !== ref.job)
  try { notes(projectId).set(key, JSON.stringify([...others, ref])) }
  catch { /* The task history still contains the source of truth. */ }
}

export function reviewReceipts(projectId: string, batches: SentBatch[]) {
  const byJob = new Map(receipts(projectId).map(ref => [ref.job, ref]))
  for (const batch of batches) if (batch.project === projectId) {
    for (const ref of batch.refs ?? []) if (ref.group === batch.group) byJob.set(ref.job, ref)
  }
  return [...byJob.values()]
}

export function latestReplies(project: Project, chapterId: string, batches: SentBatch[]) {
  const jobs = new Set(project.candidates.filter(c => c.status === 'ready' && !c.parent_candidate_id &&
    c.span?.chapter_id === chapterId && c.base_id === project.revision.id).map(c => c.job_id))
  const matches = reviewReceipts(project.id, batches).filter(r => jobs.has(r.job))
  const last = matches.at(-1)?.group
  return new Map(matches.filter(r => r.group === last).map(r => [r.pin, r]))
}

// Keep the real transcript and original message actions. Only fold consecutive
// receipts belonging to the same author action within the same conversation.
export function threads(project: Project, batches: SentBatch[] = []) {
  const byMessage = new Map(reviewReceipts(project.id, batches).filter(r => !isDiscussion(r)).map(ref => [ref.message, ref]))
  const runs: { group?: string; pins: Set<string>; messages: Message[] }[] = []
  for (const message of project.messages) {
    const ref = message.author === 'director' ? byMessage.get(message.id) : undefined
    const prior = runs.at(-1)
    if (ref && prior && prior.group === ref.group && prior.messages[0].session_id === message.session_id) {
      prior.messages.push(message)
      prior.pins.add(ref.pin)
    } else runs.push({ messages: [message], group: ref?.group, pins: new Set(ref ? [ref.pin] : []) })
  }
  return runs
}
