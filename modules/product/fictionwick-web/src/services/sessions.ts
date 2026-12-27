import type { LoginKind } from '../types/publicAuth'
import type { Session } from '../stores/access'
import { client } from './client'

export function readSession(login?: { account: string; proof: string; login_kind?: LoginKind }, signal?: AbortSignal) {
  return client.post<never, Session>('/sessions', login ? { action: 'open', ...login } : { action: 'current' }, { signal })
}

export function closeSession(scope: string) {
  return client.post<never, Session>('/sessions', { action: 'close' }, { headers: { 'X-Session-Scope': scope } })
}
