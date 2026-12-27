import type { GoogleIntent } from '../types/publicAuth'
import { notes } from '../utils/requests'
import { activeAccess, release, reportDraftProblem, type Access } from './access'

// Only the originating tab has the continuation. No address, account, proof,
// raw session scope or provider parameters are needed for the return trip.
const continuation = 'fictionwick.release.continuation'
const opening = 'fictionwick.release.opening'
interface Pending {
  intent: GoogleIntent
  home: boolean
  shelf: boolean
  project: string | null
  owner?: string
  expires: number
  memo?: { iv: number[]; bytes: number[] }
}

let pending: Pending | undefined

async function scopeMark() {
  const owner = activeAccess()
  if (!owner) return
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(owner.scope_key))
  return Array.from(new Uint8Array(bytes)).join('-')
}

export function clearReturn() {
  pending = undefined
  try {
    sessionStorage.removeItem(continuation)
    sessionStorage.removeItem(opening)
  } catch { /* Without tab storage no redirect can be started. */ }
}

function context(item: Pending) {
  return new TextEncoder().encode(JSON.stringify([continuation, item.project, item.expires]))
}

// A signed-in writer may still be composing when linking a new identity.
// Keep that text encrypted in the originating tab and restore it only after
// the server has revalidated the same session and author-specific vault.
export async function resumeBinding(owner: Access) {
  const item = pending
  if (!item?.memo || item.intent !== 'bind' || item.owner !== await scopeMark()) return
  try {
    if (!owner.vault) throw new Error('DRAFT_UNAVAILABLE')
    const bytes = await crypto.subtle.decrypt({
      name: 'AES-GCM', iv: new Uint8Array(item.memo.iv), additionalData: context(item),
    }, owner.vault.key, new Uint8Array(item.memo.bytes))
    if (activeAccess() !== owner) return
    notes(item.project || undefined).set('draft', new TextDecoder().decode(bytes))
    delete item.memo
  } catch { reportDraftProblem(owner) }
}

export async function goToGoogle(address: string, intent: GoogleIntent, signal: AbortSignal, draft?: string) {
  const params = new URLSearchParams(location.search)
  const original = activeAccess()
  const next: Pending = {
    intent, home: draft !== undefined, shelf: location.hash === '#shelf-login' || params.get('view') === 'shelf',
    project: params.get('project_id'), owner: await scopeMark(), expires: Date.now() + 600000,
  }
  if (signal.aborted || activeAccess() !== original || (intent === 'bind') !== !!original) return
  if (original) {
    const message = notes(next.project || undefined).get('draft')
    if (message) {
      if (!original.vault) {
        reportDraftProblem(original)
        throw new Error('DRAFT_UNAVAILABLE')
      }
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: context(next) },
        original.vault.key, new TextEncoder().encode(message))
      if (signal.aborted || activeAccess() !== original) return
      next.memo = { iv: Array.from(iv), bytes: Array.from(new Uint8Array(bytes)) }
    }
  }
  try {
    if (draft) sessionStorage.setItem(opening, JSON.stringify({ draft, expires: next.expires }))
    else sessionStorage.removeItem(opening)
    sessionStorage.setItem(continuation, JSON.stringify(next))
    location.replace(address)
  } catch (error) {
    clearReturn()
    throw error
  }
}

// Called once, before the router starts. An identity is never restored from
// this record. Only API-012 and the server's one-use pending flow can do that.
export function restoreReturn() {
  if (!release) return
  try {
    const value = sessionStorage.getItem(continuation)
    if (!value) return
    sessionStorage.removeItem(continuation)
    const next: Pending = JSON.parse(value)
    if (!['/', '/index.html', '/studio.html'].includes(location.pathname) || location.search || location.hash ||
        !['login', 'register', 'bind'].includes(next.intent) || !Number.isFinite(next.expires)) {
      clearReturn()
      return
    }
    pending = next
    const studio = next.intent === 'bind' ? '/scoped.html' : '/studio.html'
    const target = next.home ? '/' + (next.shelf ? '#shelf-login' : '#login') :
      studio + (next.project ? '?project_id=' + encodeURIComponent(next.project) : next.shelf ? '?view=shelf' : '')
    history.replaceState({ ...history.state, authReturn: true,
      usr: next.intent === 'bind' ? { settings: 'account' } : null }, '', target)
  } catch { clearReturn() }
}

export function returnOpening(): string {
  if (!release || !history.state?.authReturn || activeAccess()) return ''
  try {
    const value = JSON.parse(sessionStorage.getItem(opening) ?? 'null')
    if (value?.expires > Date.now() && typeof value.draft === 'string') return value.draft
  } catch { /* This tab has no opening. */ }
  return ''
}

export async function takeReturn(bind: boolean) {
  const item = pending
  if (!item || (item.intent === 'bind') !== bind) return
  pending = undefined
  if (item.expires <= Date.now() || item.owner !== await scopeMark()) return 'expired'
  return item.intent
}
