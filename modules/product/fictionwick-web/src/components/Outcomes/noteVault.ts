import type { Access } from '../../stores/access'

// Use the signed-in author's existing vault. A separate purpose and a per-book
// slot keep notes out of the chapter recovery path and out of other accounts.
const text = new TextEncoder()
export class NoteConflict extends Error {}

export async function noteVault(owner: Access, book: string) {
  if (owner.role !== 'author' || !owner.vault || !book) throw new Error('VAULT_UNAVAILABLE')
  const { key, namespace } = owner.vault
  const { signal } = owner.controller
  const additionalData = text.encode(JSON.stringify(['talewick.scoped.notes.v1', namespace, book]))
  const digest = await crypto.subtle.digest('SHA-256', additionalData)
  const slot = 'talewick.scoped.notes.' + Array.from(new Uint8Array(digest)).join('-')
  signal.throwIfAborted()

  async function read() {
    signal.throwIfAborted()
    const revision = localStorage.getItem(slot)
    if (revision === null) return { revision, value: '[]' }
    const bytes = Uint8Array.from(atob(revision), c => c.charCodeAt(0))
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData },
      key, bytes.slice(12))
    signal.throwIfAborted()
    return { revision, value: new TextDecoder().decode(plain) }
  }

  async function save(revision: string | null, value: string) {
    signal.throwIfAborted()
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const bytes = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, text.encode(value)))
    let binary = String.fromCharCode(...iv)
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
    const next = btoa(binary)
    // No unlocked fallback. A tab that read an older copy must reload instead
    // of silently replacing a newer note from another tab.
    await navigator.locks.request(slot, { signal }, () => {
      signal.throwIfAborted()
      if (revision !== localStorage.getItem(slot)) throw new NoteConflict()
      localStorage.setItem(slot, next)
    })
    signal.throwIfAborted()
    return next
  }
  return { read, save }
}
