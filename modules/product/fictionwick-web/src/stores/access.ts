import type { LocalDraft } from './drafts'

// This build only opens the browser-local guest workspace.
export const release: boolean = false
export const scoped: boolean = false
export const soloPrefix = 'fictionwick.guest'
export type Role = 'author' | 'admin' | 'reviewer'
export interface Session {
  active: boolean
  role: Role
  scope_key: string
}
export interface Vault { key: CryptoKey; namespace: string }
export interface Access extends Session {
  controller: AbortController
  notes: Map<string, string>
  pending: Map<string, LocalDraft>
  vault?: Vault
  legacy?: Vault
  deviceDrafts?: boolean
  draftWarning?: boolean
  revisions?: Map<string, Set<string>>
  layoutId?: string
  envelope?: string
}

let current: Access | undefined
export const activeAccess = () => current
export const hasRole = (role: Role) => current?.role === role
export const accessChange = 'talewick:access'
export const sessionSlot = release ? 'fictionwick.release.active' : 'talewick.scoped.active'

export function clearAccess() {
  const old = current
  current = undefined
  if (old) {
    old.controller.abort()
    old.vault = old.legacy = undefined
    old.revisions?.clear()
    old.layoutId = undefined
  }
  old?.notes.clear()
  old?.pending.clear()
  if (old) window.dispatchEvent(new Event(accessChange))
}

export function bindAccess(session: Session) {
  if (session.active !== true || typeof session.scope_key !== 'string' || !session.scope_key.trim() || (release ? session.role !== 'author'
    : !['author', 'admin', 'reviewer'].includes(session.role))) {
    throw new Error('请重新验证身份。')
  }
  clearAccess()
  current = { role: session.role, active: true, scope_key: session.scope_key, controller: new AbortController(), notes: new Map(), pending: new Map() }
  return current
}

const encode = (text: string) => new TextEncoder().encode(text)

async function invitedSecret(role: Role, login: { account: string; proof: string }) {
  const proof = encode(login.proof)
  try {
    const credential = await crypto.subtle.importKey('raw', proof, 'PBKDF2', false, ['deriveBits'])
    const salt = encode(JSON.stringify([release ? 'fictionwick.release.drafts.v1' : 'talewick.drafts.v1', role, login.account]))
    return await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt }, credential, 256)
  } finally { proof.fill(0) }
}

async function invitedVault(secret: ArrayBuffer): Promise<Vault> {
  try {
    const fingerprint = await crypto.subtle.digest('SHA-256', secret)
    const namespace = Array.from(new Uint8Array(fingerprint)).join('-')
    const key = await crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt', 'decrypt'])
    return { key, namespace }
  } finally { new Uint8Array(secret).fill(0) }
}

async function layoutId(namespace: string) {
  const bytes = await crypto.subtle.digest('SHA-256', encode('fictionwick.layout.v1.' + namespace))
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}

// Compatibility only for scoped workspaces and an invited release without API-022.
export async function unlockDrafts(access: Access, login?: { account: string; proof: string }) {
  const { subtle } = crypto
  const wrapping = await subtle.importKey('raw', await subtle.digest('SHA-256', encode(access.scope_key)),
    'AES-GCM', false, ['encrypt', 'decrypt'])
  let secret: ArrayBuffer
  if (login) {
    secret = await invitedSecret(access.role, login)
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const bytes = await subtle.encrypt({ name: 'AES-GCM', iv }, wrapping, secret)
    if (current !== access) return
    access.envelope = JSON.stringify([...iv, ...new Uint8Array(bytes)])
    try { localStorage.setItem(sessionSlot, access.envelope) } catch { access.envelope = undefined }
  } else {
    const stored = localStorage.getItem(sessionSlot)
    if (!stored) throw new Error('请重新验证身份。')
    const bytes = new Uint8Array(JSON.parse(stored))
    secret = await subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, wrapping, bytes.slice(12))
    access.envelope = stored
  }
  if (access.role === 'author') {
    const vault = await invitedVault(secret)
    const layout = await layoutId(vault.namespace)
    if (current === access) {
      access.layoutId = layout
      access.vault = vault
    }
  } else new Uint8Array(secret).fill(0)
}

export function forgetEnvelope(access: Access) {
  try {
    if (access.envelope === localStorage.getItem(sessionSlot)) localStorage.removeItem(sessionSlot)
  } catch { /* Storage was unavailable in this tab. */ }
}

export const draftProblem = 'fictionwick:local-drafts-unavailable'
export function reportDraftProblem(access?: Access) {
  if (!release || !access || access !== current || access.draftWarning) return
  access.draftWarning = true
  window.dispatchEvent(new Event(draftProblem))
}

// The root and the copies share a database so losing just the root cannot
// silently turn an existing collection into a fresh, empty one.
export function openDeviceStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('fictionwick.release.drafts.v2', 1)
    const fail = () => reject(new Error('DRAFT_UNAVAILABLE'))
    request.onerror = request.onblocked = fail
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('device')
      db.createObjectStore('copies', { keyPath: 'id' }).createIndex('bucket', 'bucket')
      db.createObjectStore('migrations')
    }
    request.onsuccess = () => resolve(request.result)
  })
}

async function deviceRoot() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let candidate: CryptoKey
  try {
    candidate = await crypto.subtle.importKey('raw', bytes, 'HKDF', false, ['deriveKey', 'deriveBits'])
  } finally { bytes.fill(0) }
  const db = await openDeviceStore()
  try {
    // The read, empty-store check and unique insert are serialized across tabs.
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['device', 'copies', 'migrations'], 'readwrite')
      const device = tx.objectStore('device')
      const read = device.get('root')
      read.onsuccess = () => {
        if (read.result !== undefined) return
        const copies = tx.objectStore('copies').count()
        const markers = tx.objectStore('migrations').count()
        markers.onsuccess = () => {
          if (copies.result || markers.result) tx.abort()
          else device.add(candidate, 'root')
        }
      }
      tx.onabort = () => reject(new Error('DRAFT_UNAVAILABLE'))
      tx.oncomplete = () => resolve()
    })
    return await new Promise<CryptoKey>((resolve, reject) => {
      const read = db.transaction('device').objectStore('device').get('root')
      const fail = () => reject(new Error('DRAFT_UNAVAILABLE'))
      read.onerror = fail
      read.onsuccess = () => {
        const key = read.result
        if (!(key instanceof CryptoKey) || key.extractable || key.algorithm.name !== 'HKDF') fail()
        else resolve(key)
      }
    })
  } finally { db.close() }
}

export async function unlockDevice(access: Access, salt: Uint8Array<ArrayBuffer>,
  login?: { account: string; proof: string }) {
  access.deviceDrafts = true
  access.revisions = new Map()
  const parameters = (purpose: string) => ({
    name: 'HKDF', hash: 'SHA-256', salt,
    info: encode(JSON.stringify([location.origin, 'fictionwick.release.drafts.v2', purpose])),
  })
  try {
    const root = await deviceRoot()
    if (current !== access) return
    const [key, opaque] = await Promise.all([
      crypto.subtle.deriveKey(parameters('content'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
      crypto.subtle.deriveBits(parameters('namespace'), root, 256),
    ])
    if (current !== access) return
    const namespace = Array.from(new Uint8Array(opaque)).join('-')
    const layout = await layoutId(namespace)
    if (current !== access) return
    access.vault = { key, namespace }
    access.layoutId = layout
    if (login) {
      const prior = await invitedVault(await invitedSecret(access.role, login))
      if (current === access) access.legacy = prior
    }
  } catch { reportDraftProblem(access) }
  finally { salt.fill(0) }
}
