import { useMemo, useSyncExternalStore } from 'react'
import { soloFallback } from './soloFallback'
import { signedAuthor } from '../pages/Access/authorSession'
import { activeAccess, scoped, soloPrefix, type Access } from './access'
import { draftsFor, forgetDraft, keep_draft, type LocalDraft } from './drafts'

type Owner = Access | string | undefined
type Registry = Map<string, unknown>
type Channel<T> = {
  subscribe: (listener: () => void) => () => void
  snapshot: () => {
    value: T; loaded: boolean; unavailable: boolean
    read: () => T; update: (next: T | ((old: T) => T)) => void; clear: () => void
  }
}

const local: Registry = new Map()
const sessions = new WeakMap<Access, Registry>()
function registry(owner: Owner) {
  if (typeof owner !== 'object') return local
  let stores = sessions.get(owner)
  if (!stores) sessions.set(owner, stores = new Map())
  return stores
}

const account = () => scoped ? activeAccess() : signedAuthor()
const version = 'review.v1'
const chapterId = 'annotations'

// IDB keys are visible even for encrypted drafts. Derive an opaque, per-vault
// record id so two simultaneous first edits cannot create duplicate rows.
async function recordId(bucket: string, owner: Owner) {
  if (!scoped) return bucket
  if (typeof owner !== 'object' || !owner.vault) throw Error('DRAFT_UNAVAILABLE')
  const bytes = new TextEncoder().encode(JSON.stringify([owner.vault.namespace, bucket]))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return version + '.' + Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
}

function channel<T>(bucket: string, owner: Owner, empty: T, validate: (v: unknown) => v is T): Channel<T> {
  const listeners = new Set<() => void>()
  const guest = !scoped && !owner
  const slot = bucket + '.pending'
  const fallback = soloFallback(bucket)
  const tabEdits = bucket + '.offline'
  let tabOnly = false
  let state = { value: empty, loaded: !bucket, unavailable: false, read, update, clear }
  let started = false
  let writable = false
  let id = ''
  let copy: LocalDraft | undefined
  let write = 0
  const current = () => !!bucket && owner === account() && registry(owner).get(bucket) === store
  function read() { return current() ? state.value : empty }
  function publish(value: T, unavailable: boolean) {
    state = { ...state, value, loaded: true, unavailable }
    listeners.forEach(listener => listener())
  }

  function recoverUnavailable() {
    if (!current() || state.loaded) return
    if (!scoped && !guest) {
      let body: string | null = null
      try { body = localStorage.getItem(slot) } catch { /* Try this tab below. */ }
      try {
        const prior = fallback.previous()
        if (body === null || body === prior) body = sessionStorage.getItem(tabEdits) ?? fallback.read()?.body ?? prior
        const restored: unknown = body ? JSON.parse(body) : empty
        if (validate(restored)) {
          tabOnly = true
          return publish(restored, true)
        }
      } catch { /* Keep the stored data intact. */ }
    }
    publish(empty, true)
  }
  // Bridge a reload between input and the IDB commit in the solo demo.
  // An empty journal is an explicit removal, distinct from a missing one.
  function persist(body: string) {
    fallback.cache(body)
    const sequence = ++write
    const previous = copy
    const chapter = { id: chapterId, title: '', body }
    copy = body ? { id, project_id: bucket, base_id: version, chapter } : undefined
    if (!scoped) {
      try { localStorage.setItem(slot, body) } catch { /* Primary IDB write still proceeds. */ }
    }
    const pending = copy ? keep_draft(bucket, version, chapter, id)
      : previous ? forgetDraft(previous) : Promise.resolve()
    void pending.then(() => {
      if (sequence !== write) return
      if (!scoped && localStorage.getItem(slot) === body) localStorage.removeItem(slot)
      fallback.forget(body)
      if (state.unavailable && current()) publish(state.value, false)
    }).catch(() => {
      if (sequence === write && current()) publish(state.value, true)
    })
  }

  function save(value: T, removing: boolean) {
    try {
      const body = removing ? '' : JSON.stringify(value)
      if (!writable) {
        if (tabOnly) {
          if (fallback.save(body)) sessionStorage.removeItem(tabEdits)
          else sessionStorage.setItem(tabEdits, body)
        }
        return publish(value, true)
      }
      if (guest) {
        if (removing) sessionStorage.removeItem(slot)
        else sessionStorage.setItem(slot, body)
      } else persist(body)
      publish(value, false)
    } catch { publish(value, true) }
  }
  function update(next: T | ((old: T) => T)) {
    if (!current() || !state.loaded) return
    const value = typeof next === 'function' ? (next as (old: T) => T)(state.value) : next
    if (!Object.is(value, state.value)) save(value, false)
  }
  function clear() {
    if (current() && state.loaded && (copy || state.unavailable || state.value !== empty)) save(empty, true)
    // The accepted workspace can unmount its reader before the caller gets
    // the receipt. Delete only that reader's exact encrypted copy.
    else if (scoped && copy && owner === account() && !registry(owner).has(bucket)) {
      void forgetDraft(copy).catch(() => { /* A closed batch cannot reopen this versioned key. */ })
    }
  }

  async function restore() {
    let unavailable = false
    if (!guest) {
      id = await recordId(bucket, owner)
      if (!current() || state.loaded) return
      const saved = await draftsFor(bucket)
      if (!current() || state.loaded) return
      unavailable = saved.unavailable
      if (unavailable && !scoped && !saved.copies.length) return recoverUnavailable()
      copy = saved.copies.find(row => row.id === id)
      if (copy && (copy.project_id !== bucket || copy.base_id !== version ||
          copy.chapter.id !== chapterId || !copy.chapter.body)) throw Error('INVALID_REVIEW')
    }
    let journal: string | null = null
    if (guest) journal = sessionStorage.getItem(slot)
    else if (!scoped) {
      try { journal = localStorage.getItem(slot) } catch { /* Still recover the IDB copy. */ }
      try {
        const backup = fallback.read()
        const prior = journal ?? copy?.chapter.body ?? ''
        const pending = sessionStorage.getItem(tabEdits)
        if (pending !== null && prior === fallback.previous()) journal = pending
        else if (backup && backup.base === prior) journal = backup.body
      } catch { /* No tab fallback available. */ }
    }
    const body = journal ?? copy?.chapter.body
    const restored: unknown = body ? JSON.parse(body) : empty
    if (body && !validate(restored)) throw Error('INVALID_REVIEW')
    // Never overwrite an unknown or unreadable prior copy with the empty default.
    writable = !unavailable
    if (writable && !guest && journal !== null) persist(journal)
    else if (writable) fallback.cache(body ?? '')
    if (writable && !scoped && !guest) {
      try { sessionStorage.removeItem(tabEdits) } catch { /* No tab storage. */ }
    }
    publish(restored as T, unavailable)
  }

  const store: Channel<T> = {
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      if (!started && current()) {
        started = true
        const timeout = setTimeout(recoverUnavailable, 3000)
        void restore().catch(() => { if (current()) publish(empty, true) })
          .finally(() => clearTimeout(timeout))
      }
      return () => {
        listeners.delete(listener)
        queueMicrotask(() => {
          const stores = registry(owner)
          if (!listeners.size && stores.get(bucket) === store) stores.delete(bucket)
        })
      }
    },
  }
  return store
}

// Use one stable schema per key. Stores are shared by mounted readers, not
// across accounts. An empty key disables all draft access.
export function useReviewStore<T>(key: string, empty: T, validate: (value: unknown) => value is T) {
  const owner = key ? account() : undefined
  const stores = registry(owner)
  const bucket = key ? soloPrefix + '.' + version + '.' + JSON.stringify([scoped ? null : owner, key]) : ''
  const disabled = useMemo(() => channel('', undefined, empty, (v): v is T => v === empty), [empty])
  let store = bucket ? stores.get(bucket) as Channel<T> | undefined : disabled
  if (!store) {
    store = channel(bucket, owner, empty, validate)
    if (bucket) stores.set(bucket, store)
  }
  return useSyncExternalStore(store.subscribe, store.snapshot)
}
