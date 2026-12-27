import { scoped, soloPrefix } from './access'
import { keepScoped, forgetScoped, scopedDrafts } from './scopedDrafts'
import type { Chapter } from '../types/workspace'

export interface LocalDraft {
  id: string
  project_id: string
  base_id: string
  chapter: Chapter
}

// Even two tabs editing the same chapter of the same revision own independent copies.
const memory = new Map<string, LocalDraft>()
const storeName = 'chapters'
let connection: Promise<IDBDatabase> | undefined

function database() {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(soloPrefix + '.drafts', 1)
    // A frozen tab can hold up the initial open without firing "blocked".
    // Retain the in-memory drafts and let an explicit save proceed. A late
    // connection is usable for future edits, never for replaying stale writes.
    const unavailable = () => reject(new Error('DRAFT_UNAVAILABLE'))
    const timer = setTimeout(unavailable, 2000)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(storeName, { keyPath: 'id' })
      store.createIndex('project', 'project_id')
    }
    request.onsuccess = () => {
      clearTimeout(timer)
      const db = request.result
      db.onversionchange = () => { db.close(); connection = undefined }
      db.onclose = () => { connection = undefined }
      connection = Promise.resolve(db)
      resolve(db)
    }
    request.onerror = request.onblocked = () => {
      clearTimeout(timer)
      unavailable()
    }
  })
}

async function access<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode)
    tx.onabort = () => reject(new Error('DRAFT_UNAVAILABLE'))
    const request = operation(tx.objectStore(storeName))
    tx.oncomplete = () => resolve(request.result)
  })
}

export async function keep_draft(project_id: string, base_id: string, chapter: Chapter,
  id: string = crypto.randomUUID()): Promise<void> {
  const copy = { id, project_id, base_id, chapter }
  if (scoped) return keepScoped(copy)
  memory.set(id, copy)
  await access('readwrite', store => store.put(copy))
  if (memory.get(id) === copy) memory.delete(id)
}

function same(left: LocalDraft | undefined, right: LocalDraft) {
  return left?.project_id === right.project_id && left.base_id === right.base_id &&
    left.chapter.id === right.chapter.id && left.chapter.title === right.chapter.title &&
    left.chapter.body === right.chapter.body
}

export async function forgetDraft(copy: LocalDraft) {
  if (scoped) return forgetScoped(copy, same)
  // The tab that created a recovered copy may still be editing. Compare and
  // remove in one transaction so it cannot lose a newer local change.
  if (same(memory.get(copy.id), copy)) memory.delete(copy.id)
  await access('readwrite', store => {
    const read = store.get(copy.id)
    read.onsuccess = () => { if (same(read.result, copy)) store.delete(copy.id) }
    return read
  })
}

export async function draftsFor(project: string) {
  if (scoped) return scopedDrafts(project)
  const cached = new Map<string, LocalDraft>()
  let unavailable = false
  try {
    const saved: LocalDraft[] = await access('readonly', store => store.index('project').getAll(project))
    for (const copy of saved) cached.set(copy.id, copy)
  } catch {
    unavailable = true
  }
  for (const copy of memory.values()) {
    if (copy.project_id === project) cached.set(copy.id, copy)
  }
  return { copies: [...cached.values()], unavailable }
}
