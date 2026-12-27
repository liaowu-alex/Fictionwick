import { scoped } from './access'
import { signedAuthor } from '../pages/Access/authorSession'

// The signed solo demo can outlive a temporarily unavailable IndexedDB.
// Only reconcile an offline edit if the database still contains its base.
// Never pass a scoped record (including its identifier) to Web Storage.
export function soloFallback(bucket: string) {
  const key = bucket + '.offline'
  const last = bucket + '.last'
  const author = scoped ? '' : signedAuthor()
  const allowed = () => !!author && signedAuthor() === author
  function read() {
    if (!allowed()) return
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (typeof saved?.base === 'string' && typeof saved?.body === 'string') {
        return { base: saved.base as string, body: saved.body as string }
      }
    } catch { /* Use the in-tab backup. */ }
  }
  function previous() {
    if (allowed()) {
      try { return sessionStorage.getItem(last) ?? '' } catch { /* blocked */ }
    }
    return ''
  }
  function cache(body: string) {
    if (!allowed()) return
    try {
      if (body) sessionStorage.setItem(last, body)
      else sessionStorage.removeItem(last)
    } catch { /* Independent of the primary store. */ }
  }
  function save(body: string) {
    if (!allowed()) return false
    const base = read()?.base ?? previous()
    try {
      localStorage.setItem(key, JSON.stringify({ base, body }))
      return true
    } catch { return false }
  }
  function forget(body: string) {
    if (read()?.body !== body) return
    try { localStorage.removeItem(key) } catch { /* Safe to recheck later. */ }
  }
  return { read, previous, cache, save, forget }
}
