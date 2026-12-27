import { activeAccess, openDeviceStore, reportDraftProblem, type Access, type Vault } from './access'
import type { LocalDraft } from './drafts'
import type { Workspace } from '../types/workspace'

interface Record {
  id: string
  bucket: string
  iv: Uint8Array<ArrayBuffer>
  bytes: ArrayBuffer
}

const text = new TextEncoder()
let queued = Promise.resolve()

function serialize<T>(operation: () => Promise<T>) {
  const result = queued.then(operation)
  queued = result.then(() => {}, () => {})
  return result
}

function openInvitedStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('talewick.scoped.drafts', 1)
    const fail = () => reject(new Error('DRAFT_UNAVAILABLE'))
    open.onblocked = open.onerror = fail
    open.onupgradeneeded = () => {
      open.result.createObjectStore('drafts', { keyPath: 'id' }).createIndex('bucket', 'bucket')
    }
    open.onsuccess = () => resolve(open.result)
  })
}

async function transaction<T>(device: boolean, mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>, markers = false) {
  const db = await (device ? openDeviceStore() : openInvitedStore())
  try {
    return await new Promise<T>((resolve, reject) => {
      const table = device ? 'copies' : 'drafts'
      const tx = db.transaction(markers ? [table, 'migrations'] : table, mode)
      const request = operation(tx.objectStore(table))
      tx.onabort = () => reject(new Error('DRAFT_UNAVAILABLE'))
      tx.oncomplete = () => resolve(request.result)
    })
  } finally { db.close() }
}

async function bucket(namespace: string, project: string) {
  const digest = await crypto.subtle.digest('SHA-256', text.encode(JSON.stringify([namespace, project])))
  return Array.from(new Uint8Array(digest)).join('-')
}

function rowId(vault: Vault, device: boolean, id: string) {
  return device ? bucket(vault.namespace, JSON.stringify(['copy', id])) : id
}

async function encode(copy: LocalDraft, vault: Vault, device: boolean): Promise<Record> {
  const group = await bucket(vault.namespace, copy.project_id)
  const id = await rowId(vault, device, copy.id)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv,
    additionalData: text.encode(group + id) }, vault.key, text.encode(JSON.stringify(copy)))
  return { id, bucket: group, iv, bytes }
}

async function decode(row: Record, vault: Vault, device: boolean, project: string): Promise<LocalDraft> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv,
    additionalData: text.encode(row.bucket + row.id) }, vault.key, row.bytes)
  const copy: LocalDraft = JSON.parse(new TextDecoder().decode(plain))
  if (copy.project_id !== project || typeof copy.base_id !== 'string' || typeof copy.id !== 'string' ||
      typeof copy.chapter?.body !== 'string' || typeof copy.chapter?.title !== 'string' ||
      typeof copy.chapter?.id !== 'string' || await rowId(vault, device, copy.id) !== row.id) {
    throw new Error('DRAFT_UNAVAILABLE')
  }
  return copy
}

function current(owner: Access) {
  if (activeAccess() !== owner || owner.controller.signal.aborted) throw new Error('DRAFT_UNAVAILABLE')
}

async function importCopy(owner: Access, vault: Vault, prior: Vault, row: Record, project: string) {
  const stamp = await bucket(vault.namespace, JSON.stringify([row.bucket, row.id, Array.from(row.iv)]))
  const done = await transaction(true, 'readonly', store =>
    store.transaction.objectStore('migrations').get(stamp), true)
  if (done === true) return
  current(owner)
  const original = await decode(row, prior, false, project)
  // Authenticate first. Existing different content keeps its own identity.
  // A deterministic alternate ID also handles interruption before the marker.
  for (const copy of [original, { ...original, id: stamp }]) {
    const sealed = await encode(copy, vault, true)
    current(owner)
    await transaction(true, 'readwrite', store => {
      current(owner)
      const request = store.get(sealed.id)
      request.onsuccess = () => {
        if (!request.result && activeAccess() === owner) store.add(sealed)
      }
      return request
    })
    const stored: Record = await transaction(true, 'readonly', store => store.get(sealed.id))
    current(owner)
    if (stored.bucket !== sealed.bucket ||
        JSON.stringify(await decode(stored, vault, true, project)) !== JSON.stringify(copy)) continue
    current(owner)
    // Commit only for the exact row we just read back and authenticated.
    await transaction(true, 'readwrite', store => {
      const request = store.get(sealed.id)
      request.onsuccess = () => {
        if (activeAccess() !== owner || request.result?.iv.toString() !== stored.iv.toString()) {
          store.transaction.abort()
        } else store.transaction.objectStore('migrations').put(true, stamp)
      }
      return request
    }, true)
    return
  }
  throw new Error('DRAFT_UNAVAILABLE')
}

export function prepareDrafts(owner: Access, workspace: Workspace) {
  const { vault, legacy, revisions } = owner
  if (!revisions || !vault || owner !== activeAccess()) return
  const project = workspace.project
  if (project) revisions.set(project.id, new Set([project.revision.id, ...project.history]))
  if (!legacy) return
  // Never scan other authors' rows. Use only the authenticated shelf and its
  // exact old bucket names. Preserve the originals even on partial failure.
  const projects = new Set(['', ...workspace.books.map(book => book.id)])
  if (project) projects.add(project.id)
  return serialize(async () => {
    try {
      for (const id of projects) {
        for (const name of [id, JSON.stringify(['archive-pending.v1', id || null])]) {
          current(owner)
          const group = await bucket(legacy.namespace, name)
          const rows: Record[] = await transaction(false, 'readonly', store => store.index('bucket').getAll(group))
          for (const row of rows) {
            current(owner)
            try { await importCopy(owner, vault, legacy, row, name) }
            catch { reportDraftProblem(owner) }
          }
        }
      }
      owner.legacy = undefined
    } catch { reportDraftProblem(owner) }
  })
}

export function keepScoped(copy: LocalDraft) {
  const access = activeAccess()
  access?.pending.set(copy.id, copy)
  const vault = access?.vault
  const device = !!access?.deviceDrafts
  // A queued edit can only finish in the vault captured when it was typed.
  return serialize(async () => {
    if (!access || !vault) throw new Error('DRAFT_UNAVAILABLE')
    const row = await encode(copy, vault, device)
    await transaction(device, 'readwrite', store => store.put(row))
    if (access.pending.get(copy.id) === copy) access.pending.delete(copy.id)
  }).catch(error => { reportDraftProblem(access); throw error })
}

export function forgetScoped(copy: LocalDraft, same: (a: LocalDraft | undefined, b: LocalDraft) => boolean) {
  const access = activeAccess()
  return serialize(async () => {
    if (!access?.vault) throw new Error('DRAFT_UNAVAILABLE')
    const { vault } = access
    const device = !!access.deviceDrafts
    const pending = access.pending.get(copy.id)
    if (same(pending, copy)) access.pending.delete(copy.id)
    const id = await rowId(vault, device, copy.id)
    const row: Record | undefined = await transaction(device, 'readonly', store => store.get(id))
    if (!row || row.bucket !== await bucket(vault.namespace, copy.project_id)) return
    if (!same(await decode(row, vault, device, copy.project_id), copy)) return
    current(access)
    await transaction(device, 'readwrite', store => {
      const read = store.get(row.id)
      read.onsuccess = () => {
        if (activeAccess() === access && read.result?.iv.toString() === row.iv.toString()) store.delete(row.id)
      }
      return read
    })
  }).catch(error => { reportDraftProblem(access); throw error })
}

export function scopedDrafts(project: string) {
  const access = activeAccess()
  return serialize(async () => {
    const copies = new Map<string, LocalDraft>()
    let unavailable = false
    try {
      if (!access?.vault) throw new Error('DRAFT_UNAVAILABLE')
      const { vault } = access
      const device = !!access.deviceDrafts
      const group = await bucket(vault.namespace, project)
      const rows: Record[] = await transaction(device, 'readonly', store => store.index('bucket').getAll(group))
      for (const row of rows) {
        current(access)
        try {
          const copy = await decode(row, vault, device, project)
          if (device && project && !project.startsWith('["archive-pending.v1",') &&
              !access.revisions?.get(project)?.has(copy.base_id)) {
            unavailable = true
            continue
          }
          copies.set(copy.id, copy)
        } catch { unavailable = true }
      }
    } catch { unavailable = true }
    if (access && access === activeAccess()) {
      if (unavailable) reportDraftProblem(access)
      for (const copy of access.pending.values()) if (copy.project_id === project) copies.set(copy.id, copy)
    } else copies.clear()
    return { copies: [...copies.values()], unavailable }
  })
}
