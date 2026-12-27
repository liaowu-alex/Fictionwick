import type { Preferences } from '../pages/Profile/preferences'
import type { Book } from '../types/workspace'

type Alert = 'notifyReply' | 'notifyFull' | 'notifyAttention' | 'notifyFailure'
type Options = Pick<Preferences, Alert | 'quiet' | 'desktopAlert' | 'taskSound'>

// The initial shelf establishes a baseline, including old unread deliveries.
// Keep a small ID-only history so a stale poll cannot replay a notification.
export function trackStoryAlerts() {
  const seen = new Map<string, Set<string>>()
  return (books: Book[], prefs: Options) => {
    const events: Alert[] = []
    for (const book of books) {
      const known = seen.get(book.id)
      const recorded = known ?? new Set<string>()
      const { action_job_id: action, action_status: status, last_delivery_id: delivery } = book
      function observe(id: string, kind: Alert, suppress = false) {
        if (recorded.has(id)) return
        if (known && !suppress && !prefs.quiet && prefs[kind] && (prefs.desktopAlert || prefs.taskSound)) events.push(kind)
        recorded.add(id)
      }
      if (action && status) observe(status + ':' + action, status === 'failed' ? 'notifyFailure' : 'notifyAttention')
      // A question can both deliver a message and wait for input. Notify only once.
      if (delivery) observe('delivery:' + delivery, book.last_delivery_scope === 'full' ? 'notifyFull' : 'notifyReply', delivery === action)
      if (recorded.size > 20) seen.set(book.id, new Set([...recorded].slice(-10)))
      else if (!known) seen.set(book.id, recorded)
    }
    return events
  }
}
