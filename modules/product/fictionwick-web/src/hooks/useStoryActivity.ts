import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react'
import { useLanguage } from '../i18n'
import { signedAuthor } from '../pages/Access/authorSession'
import { createDropSound } from '../pages/Home/dropSound'
import { usePreferences } from '../pages/Profile/preferences'
import { readWorkspace } from '../services/workspaces'
import { activeAccess, scoped, soloPrefix } from '../stores/access'
import { markStoryRead, seenKey, unseenStories } from '../stores/storyActivity'
import { trackStoryAlerts } from '../stores/storyAlerts'
import type { Book } from '../types/workspace'

type Activity = { books: Book[]; unread: Set<string>; arrived: Set<string> }
export const StoryActivity = createContext<(Activity & { showDots: boolean }) | undefined>(undefined)
export const useActivity = () => useContext(StoryActivity)
const interval = Number(import.meta.env.VITE_POLL_MS) || 2400

// The rail and library share a single observer. A list refresh must never move
// the editor to a new revision, reset typed text or acknowledge an unseen reply.
export function useStoryActivity(books: Book[], enabled: boolean, readingId?: string) {
  const [snapshot, set] = useState<Activity & { source: Book[] }>()
  const owner = activeAccess()
  const author = !scoped && signedAuthor()
  const { prefs } = usePreferences()
  const { t } = useLanguage()
  const background = !prefs.quiet && (prefs.taskSound || prefs.desktopAlert)
  const alerts = useMemo(() => enabled && {
    owner, author, track: trackStoryAlerts(), sound: createDropSound(),
  }, [enabled, owner, author])
  useLayoutEffect(() => {
    if (!alerts) return
    return () => alerts.sound.dispose()
  }, [alerts])
  useLayoutEffect(() => {
    if (!alerts || alerts.owner !== activeAccess() || alerts.author !== (!scoped && signedAuthor())) return
    const events = alerts.track(snapshot?.source === books ? snapshot.books : books, prefs)
    if (!events.length) return
    if (prefs.taskSound) alerts.sound.play(0)
    if (!prefs.desktopAlert || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const text = {
      notifyAttention: t('有创作任务需要你处理。', 'A writing task needs your attention.'),
      notifyFailure: t('有创作任务失败，请返回工作台查看。', 'A writing task failed. Open the studio to review it.'),
      notifyFull: t('整篇候选稿已完成。', 'Your full draft is ready.'),
      notifyReply: t('创作总监已回复。', 'Your director replied.'),
    }
    const body = events.length === 1 ? text[events[0]] : t('多项创作任务有新进展。', 'Several writing tasks have updates.')
    try {
      // No title, text, identifiers or deep links in system notifications.
      new Notification('Fictionwick', { body, silent: true, tag: 'fictionwick-activity' })
    } catch { /* Some browsers support only service-worker notifications. */ }
  }, [alerts, books, prefs, snapshot, t])
  useLayoutEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const valid = () => !controller.signal.aborted && owner === activeAccess() && author === (!scoped && signedAuthor())
    let current = books
    let unread = unseenStories(current)
    let timer = 0
    let loading = false
    function publish(animate: boolean) {
      const next = unseenStories(current)
      const arrived = new Set(animate ? [...next].filter(id => !unread.has(id)) : [])
      unread = next
      const list = current
      set(previous => {
        if (previous && previous.source === books && previous.unread.size === next.size && [...next].every(id => previous.unread.has(id))
          && previous.books.length === list.length && previous.books.every((book, index) => {
            const other = list[index]
            return book.id === other.id && book.title === other.title && book.state === other.state &&
              book.updated_at === other.updated_at && book.busy === other.busy && book.last_delivery_id === other.last_delivery_id &&
              book.last_delivery_scope === other.last_delivery_scope && book.action_status === other.action_status &&
              book.action_job_id === other.action_job_id && book.has_final === other.has_final && book.current_chars === other.current_chars
          })) return previous
        return { source: books, books: list, unread: next, arrived }
      })
    }
    function schedule() {
      clearTimeout(timer)
      if (!valid() || (document.hidden && !background)) return
      timer = window.setTimeout(check, current.some(b => b.busy) ? interval : 30000)
    }
    async function check() {
      if (!valid() || loading || (document.hidden && !background)) return
      loading = true
      try {
        const next = await readWorkspace(undefined, undefined, controller.signal)
        if (!valid()) return
        current = next.books
        publish(true)
      } catch { /* Leave the last good status visible until the next successful read. */ }
      finally { loading = false; schedule() }
    }
    function wake() {
      if (document.hidden && !background) clearTimeout(timer)
      else void check()
    }
    function storage(e: StorageEvent) {
      if (scoped || !e.key?.startsWith(soloPrefix + '.studio.book.')) return
      if (e.key.endsWith('.' + seenKey) || e.key.endsWith('.run')) void check()
    }
    publish(false)
    schedule()
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', wake)
    window.addEventListener('storage', storage)
    return () => {
      controller.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('focus', wake)
      window.removeEventListener('storage', storage)
    }
  }, [books, enabled, owner, author, background])

  const displayed = readingId && books.find(book => book.id === readingId)?.last_delivery_id
  const latest = readingId && snapshot?.books.find(book => book.id === readingId)?.last_delivery_id
  const awaiting = !!readingId && snapshot?.unread.has(readingId)
  useLayoutEffect(() => {
    if (!enabled || !readingId || !awaiting || !displayed || displayed !== latest) return
    function acknowledge() {
      if (document.hidden || owner !== activeAccess()) return
      markStoryRead(readingId!, displayed!)
      set(prior => {
        if (!prior || !prior.unread.has(readingId!)) return prior
        const unread = new Set(prior.unread)
        unread.delete(readingId!)
        return { ...prior, unread }
      })
    }
    acknowledge()
    document.addEventListener('visibilitychange', acknowledge)
    return () => document.removeEventListener('visibilitychange', acknowledge)
  }, [readingId, enabled, displayed, latest, owner, awaiting])
  // Use a newly committed library immediately. A poll for the previous list
  // must not overwrite a move or discard its Undo before the next layout pass.
  return useMemo(() => enabled && snapshot
    ? { ...snapshot, showDots: prefs.showDots, books: snapshot.source !== books ? books : snapshot.books }
    : undefined, [enabled, snapshot, books, prefs.showDots])
}
