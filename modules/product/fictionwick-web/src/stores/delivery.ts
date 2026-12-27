import { validReferences, type Inspiration } from './inspirations'
import { notes } from '../utils/requests'

// A retry always goes through run() and its original request ID. This record is
// presentation state, never a queue or authorization to dispatch on mount.
export type Delivery = {
  kind: 'chat' | 'plan'
  text: string
  at: string
  sample?: boolean
  fileIds?: string[]
  references?: Inspiration[]
  state: 'sending' | 'failed' | 'unknown' | 'saving'
  reason?: string
  requestId?: string
}

export function rememberDelivery(project?: string, failure?: Delivery) {
  try {
    notes(project).set('delivery', failure ? JSON.stringify(failure) : '')
  } catch { /* The composer and its original request remain available in memory. */ }
}

export function readDelivery(project?: string): Delivery | undefined {
  try {
    const value = JSON.parse(notes(project).get('delivery') || 'null')
    if (value && (value.kind === 'chat' || value.kind === 'plan') &&
      typeof value.text === 'string' && typeof value.at === 'string' &&
      (value.state === 'failed' || value.state === 'unknown') &&
      (value.requestId === undefined || typeof value.requestId === 'string') &&
      (value.references === undefined || validReferences(value.references)) &&
      (!value.fileIds || (Array.isArray(value.fileIds) && value.fileIds.every((id: unknown) => typeof id === 'string'))) &&
      (value.sample === undefined || typeof value.sample === 'boolean') &&
      (!value.reason || typeof value.reason === 'string')) return value
  } catch { /* Ignore damaged UI metadata. */ }
}
