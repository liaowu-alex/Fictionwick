import type { Book } from '../types/workspace'
import { notes } from '../utils/requests'
import { scoped } from './access'

// Only delivery identities are compared. Times also change on ordinary edits,
// and a stopped task may have ended without handing anything to the author.
export const seenKey = 'lastSeenDelivery.v1'
const fallback = new Map<string, string>()
function lastRead(id: string) {
  try { return notes(id).get(seenKey) || (!scoped && fallback.get(id)) || '' }
  catch { return scoped ? '' : fallback.get(id) ?? '' }
}

export function markStoryRead(id: string, delivery: string) {
  try { notes(id).set(seenKey, delivery) }
  catch { if (!scoped) fallback.set(id, delivery) }
}

export function rememberFirstDelivery(id: string, delivery?: string | null) {
  // A first visit establishes a baseline, even if the book has no replies yet.
  if (delivery !== undefined && !lastRead(id)) markStoryRead(id, delivery || '-')
}

export function unseenStories(books: Book[]) {
  const unread = new Set<string>()
  for (const { id, last_delivery_id: delivery } of books) {
    if (delivery === undefined) continue
    const read = lastRead(id)
    if (!read) rememberFirstDelivery(id, delivery)
    else if (delivery && read !== delivery) unread.add(id)
  }
  return unread
}
