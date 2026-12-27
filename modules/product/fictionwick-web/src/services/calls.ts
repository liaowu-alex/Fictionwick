import { client } from './client'
import type { CallQuery, Ledger } from '../types/billing'

export function readCalls(params: CallQuery, signal: AbortSignal) {
  return client.get<never, Ledger>('/calls', { params, signal })
}
