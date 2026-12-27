import { useSyncExternalStore } from 'react'
import { archiveSync, putArchive, readArchives } from '../services/archives'
import { ApiError } from '../services/client'
import type { Archive, ArchiveValues, Kind, SaveEntry } from '../types/archives'
import { notes } from '../utils/requests'
import { accessChange, activeAccess, type Access } from './access'
import { draftsFor, forgetDraft, keep_draft, type LocalDraft } from './drafts'
import { ideas } from './storyIdeas'

export { archiveSync }
type Problem = { pending: SaveEntry; draft: LocalDraft; remote?: Archive; warning: string }
type State = {
  rows: Map<string, Archive>
  reads: Map<string, Promise<string>>
  writes: Map<string, Promise<boolean>>
  problems: Map<string, Problem>
  failures: Problem[]
}
const states = new WeakMap<Access, State>()
const empty: Problem[] = []
const change = 'fictionwick:archives'
const bucket = (project?: string) => JSON.stringify(['archive-pending.v1', project])
const slot = (kind: Kind, id: string, project?: string | null) => JSON.stringify([kind, id, project])
function notify(state: State) {
  state.failures = state.problems.size ? [...state.problems.values()] : empty
  window.dispatchEvent(new Event(change))
}
function subscribe(listener: () => void) {
  window.addEventListener(change, listener)
  window.addEventListener(accessChange, listener)
  return () => {
    window.removeEventListener(change, listener)
    window.removeEventListener(accessChange, listener)
  }
}
function failures() {
  const owner = activeAccess()
  return (owner && states.get(owner)?.failures) || empty
}
export const useArchiveProblems = () => useSyncExternalStore(subscribe, failures)

export function records<K extends Kind>(kind: K, project?: string) {
  const owner = activeAccess()
  const state = owner && states.get(owner)
  return [...(state?.rows.values() ?? [])].filter(row => row.archive_kind === kind &&
    (row.project_id ?? undefined) === project) as Archive<K>[]
}

export async function refreshAnnotations(project: string) {
  const owner = activeAccess()
  const state = owner && states.get(owner)
  if (!state) throw new Error('请重新登录。')
  const entries = await readArchives('annotations', project)
  if (activeAccess() !== owner) throw new Error('请重新登录。')
  for (const row of records('annotations', project)) state.rows.delete(slot('annotations', row.id, project))
  for (const row of entries) state.rows.set(slot('annotations', row.id, project), row)
  notify(state)
  return entries
}

// Wait for the last queued write of each batch, including new batches which
// are not present in the acknowledged records yet.
export async function flushAnnotations(project: string, candidate?: string) {
  const owner = activeAccess()
  const state = owner && states.get(owner)
  if (!state) return false
  const belongs = (row: SaveEntry) => row.project_id === project && row.archive_kind === 'annotations' &&
    (row.value && 'candidate_id' in row.value ? row.value.candidate_id : undefined) === candidate
  await Promise.all([...state.writes].filter(([key]) => {
    const [kind,,pid] = JSON.parse(key)
    return kind === 'annotations' && pid === project
  }).map(([,request]) => request))
  return owner === activeAccess() && !state.failures.some(problem => belongs(problem.pending))
}

function publishAccount() {
  const cache = notes()
  const saved = records('favorites')[0]?.value.ids ?? []
  const profile = records('profile')[0]
  cache.set('authorProfile.v1', profile ? JSON.stringify(profile.value) : '')
  cache.set('custom-skills.v1.session', JSON.stringify(records('skill').map(row => ({ id: row.id, ...row.value }))))
  cache.set('inspirations.v1', JSON.stringify(records('inspiration').map(row => ({ id: row.id, ...row.value }))))
  cache.set('skill-picks.session', JSON.stringify(saved))
  cache.set('prompts', JSON.stringify(ideas.filter((_,i) => saved.includes('opening-' + i))))
}

async function restore(owner: Access, state: State, project?: string) {
  const kinds: Kind[] = project ? ['notes', 'annotations'] : ['profile','preferences','skill','inspiration','favorites']
  const [items, local] = await Promise.all([
    Promise.all(kinds.map(kind => readArchives(kind, project))),
    draftsFor(bucket(project)),
  ])
  if (activeAccess() !== owner) return ''
  for (const row of items.flat()) state.rows.set(slot(row.archive_kind, row.id, project), row)
  if (!project) {
    publishAccount()
    const prefs = records('preferences')[0]
    if (prefs) notes().set('preferences', JSON.stringify(prefs.value))
    window.dispatchEvent(new Event('fictionwick:preferences-loaded'))
  }
  for (const draft of local.copies) {
    const pending: SaveEntry = JSON.parse(draft.chapter.body)
    if (!kinds.includes(pending.archive_kind) || pending.project_id !== project ||
        draft.id !== pending.request_id || !pending.id) continue
    const key = slot(pending.archive_kind, pending.id, project)
    const latest = state.rows.get(key)
    state.problems.set(key, { pending, draft, warning: 'Review the unsynced changes on this device before trying again.',
      remote: latest && latest.version !== pending.version ? latest : undefined })
  }
  notify(state)
  return ''
}

// Keep only the current authenticated session's cache. No local demo rows are imported.
export function openArchives(project?: string) {
  const owner = activeAccess()
  if (!owner || owner.role !== 'author' || !archiveSync) return
  let state = states.get(owner)
  if (!state) {
    state = { rows: new Map(), reads: new Map(), writes: new Map(), problems: new Map(), failures: [] }
    states.set(owner, state)
  }
  const id = bucket(project)
  if (!state.reads.has(id)) {
    const result = restore(owner, state, project).catch(() => 'Could not read your saved work. Reload the page.')
    state.reads.set(id, result)
  }
  return state.reads.get(id)
}

export function saveArchive<K extends Kind>(kind: K, input: ArchiveValues[K] | null, id?: string, project?: string,
  resolution?: Problem, merge?: (latest: ArchiveValues[K]) => ArchiveValues[K]): Promise<boolean> {
  const owner = activeAccess()
  const state = owner && states.get(owner)
  if (!owner || !state || !archiveSync) return Promise.resolve(false)
  const name = id ?? records(kind, project)[0]?.id ?? kind
  const key = slot(kind, name, project)
  async function submit(access: Access, store: State) {
    if (activeAccess() !== access) return false
    const problem = store.problems.get(key)
    if (problem?.remote && resolution !== problem) return false
    const latest = resolution?.remote ?? store.rows.get(key)
    const version = latest?.version ?? 0
    const value = latest && merge ? merge(latest.value as ArchiveValues[K]) : input
    const repeat = !resolution?.remote && problem && JSON.stringify(value) === JSON.stringify(problem.pending.value)
    const pending: SaveEntry = repeat ? problem.pending : {
      project_id: project, id: name, archive_kind: kind, version, value, request_id: crypto.randomUUID(),
    }
    const draft: LocalDraft = { project_id: bucket(project), base_id: 'archive.v1', id: pending.request_id,
      chapter: { id: kind, title: '', body: JSON.stringify(pending) } }
    let protectedCopy = true
    try { await keep_draft(draft.project_id, draft.base_id, draft.chapter, draft.id) }
    catch { protectedCopy = false }
    if (activeAccess() !== access) return false
    if (protectedCopy && problem && problem.draft.id !== draft.id) void forgetDraft(problem.draft).catch(() => {})
    try {
      const receipt = await putArchive(pending)
      if (activeAccess() !== access) return false
      if (value === null) {
        store.rows.delete(key)
        const [favorites, preferences] = await Promise.all([readArchives('favorites'), readArchives('preferences')])
        if (activeAccess() !== access) return false
        for (const row of [...favorites, ...preferences]) {
          const name = slot(row.archive_kind, row.id)
          if (row.version > (store.rows.get(name)?.version ?? 0)) store.rows.set(name, row)
        }
        const prefs = records('preferences')[0]
        if (prefs) notes().set('preferences', JSON.stringify(prefs.value))
        window.dispatchEvent(new Event('fictionwick:preferences-loaded'))
      } else if (kind === 'skill' || kind === 'inspiration') {
        const [current] = await readArchives(kind, project, name)
        if (activeAccess() !== access) return false
        if (current.version !== receipt.version) throw new ApiError('存档已变化。', 'CONFLICT')
        store.rows.set(key, current)
      } else store.rows.set(key, { project_id: project, archive_kind: kind, id: name, version: receipt.version, value })
      store.problems.delete(key)
      if (!project) publishAccount()
      notify(store)
      void forgetDraft(draft).catch(() => {})
      return true
    } catch (error) {
      if (activeAccess() !== access) return false
      let remote: Archive | undefined
      const conflict = error instanceof ApiError && error.code === 'CONFLICT'
      if (conflict) {
        try { remote = (await readArchives(kind, project, name))[0] }
        catch { /* Keep the old version until an authorized comparison is available. */ }
      }
      if (activeAccess() !== access) return false
      const warning = remote ? 'Save conflict. Compare the latest version before deciding whether to resubmit.'
        : conflict ? 'Save conflict. The latest version is unavailable. Keep your local changes and reload to check whether the item was deleted.'
        : protectedCopy ? 'Changes have not synced. An encrypted copy is stored on this device.' : 'Changes could not be synced or saved on this device. Copy your changes now.'
      store.problems.set(key, { pending, draft, remote, warning })
      notify(store)
      return false
    }
  }
  const next = (state.writes.get(key) ?? Promise.resolve(true)).then(() => submit(owner,state))
  state.writes.set(key, next)
  void next.finally(() => { if (state.writes.get(key) === next) state.writes.delete(key) })
  return next
}

export function retryArchive(problem: Problem) {
  const { archive_kind, id, project_id, value } = problem.pending
  return saveArchive(archive_kind, value, id, project_id ?? undefined, problem)
}
