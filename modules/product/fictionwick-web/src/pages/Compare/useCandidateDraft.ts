import { archiveSync } from '../../stores/archives'
import { batchVersion, savedBatches } from './archiveBatch'
import { useEffect, useMemo, useRef, useState } from 'react'
import { scoped, soloPrefix } from '../../stores/access'
import { soloFallback } from '../../stores/soloFallback'
import { signedAuthor } from '../Access/authorSession'
import { draftsFor, forgetDraft, keep_draft, type LocalDraft } from '../../stores/drafts'
import type { Candidate, Chapter, Revision } from '../../types/workspace'

function serialize(copies: LocalDraft[]) {
  return copies.length ? JSON.stringify([...copies].sort((a,b) => a.id.localeCompare(b.id))) : ''
}

// Never mix a proposed manuscript with the author's current chapter drafts.
// The same store also enforces the account boundary in the scoped edition.
export function useCandidateDraft(project: string, candidate: Candidate, original?: Revision) {
  const baseVersion = useMemo(() => archiveSync ? batchVersion(project,candidate.id,candidate.revision_id) : '',
    [project,candidate.id,candidate.revision_id])
  const key = [archiveSync ? 'synced-proposal:' + baseVersion : 'proposal', project, candidate.id, candidate.revision_id].join(':')
  const bucket = scoped ? key : JSON.stringify([signedAuthor(), key])
  const slot = soloPrefix + '.proposal.' + bucket
  const fallback = useMemo(() => soloFallback(slot), [slot])
  const [tabOnly, setTabOnly] = useState(false)
  const [drafts, setDrafts] = useState<LocalDraft[]>()
  const [unavailable, warn] = useState(false)
  const [pending, setPending] = useState(0)
  const [failed, setFailed] = useState(false)
  const latest = useRef(new Map<string, LocalDraft>())
  useEffect(() => {
    let active = true
    async function restore() {
      // A demo tab can outlive a blocked IndexedDB connection. Only the
      // unscoped demo may recover this tab's copy; scoped text stays encrypted.
      let local: LocalDraft[] | undefined
      if (!scoped) {
        try {
          const saved = JSON.parse(sessionStorage.getItem(slot) ?? 'null')
          if (Array.isArray(saved)) local = saved
        } catch { /* Fall back to the regular draft store. */ }
      }
      const { copies, unavailable } = local ? { copies: local, unavailable: true } : await draftsFor(bucket)
      if (!active) return
      const backup = fallback.read()
      const base = serialize(copies)
      let recovered = copies
      if (!local && !scoped) {
        const body = unavailable ? backup?.body ?? fallback.previous()
          : backup?.base === base ? backup.body : undefined
        if (body) {
          try {
            const data = JSON.parse(body)
            if (Array.isArray(data)) recovered = data
          } catch { /* Keep authenticated copies. */ }
        }
      }
      const entries = recovered.filter(c => c?.project_id === bucket && c.base_id === candidate.revision_id &&
        typeof c.id === 'string' && typeof c.chapter?.id === 'string' &&
        typeof c.chapter.title === 'string' && typeof c.chapter.body === 'string')
      latest.current = new Map(entries.map(c => [c.chapter.id, c]))
      if (!scoped && !unavailable) {
        const body = serialize(entries)
        fallback.cache(body)
        if (backup && body === backup.body && backup.base === base && entries.length) {
          setPending(n => n + 1)
          void Promise.all(entries.map(c => keep_draft(bucket, c.base_id, c.chapter, c.id)))
            .then(() => fallback.forget(body))
            .catch(() => { if (active) setTabOnly(true) })
            .finally(() => setPending(n => n - 1))
        }
      }
      setDrafts([...latest.current.values()])
      setTabOnly(unavailable && !scoped)
      warn(unavailable && scoped)
    }
    void restore().catch(() => {
      if (active) { warn(true); setDrafts([]) }
    })
    return () => { active = false }
  }, [bucket, slot, fallback, candidate.revision_id])

  const batches = archiveSync ? savedBatches(project, candidate.id, candidate.revision_id) : []
  const remote = batches.findLast(batch => batch.value.items.some(i => i.status === 'pending')) ?? batches.at(-1)
  const changed: Chapter[] = []
  const chapters = original?.chapters.map(chapter => {
    if (candidate.status !== 'ready') return chapter
    const synced = remote?.value.chapters.find(row => row.id === chapter.id)
    const edit = drafts?.find(d => d.chapter.id === chapter.id)?.chapter ?? (synced && { ...chapter, body: synced.body })
    if (!edit || edit.title === chapter.title && edit.body === chapter.body) return chapter
    changed.push(edit)
    return edit
  }) ?? []
  const empty = chapters.findIndex(c => !c.body.trim())

  function keepTab() {
    if (scoped) { warn(true); return }
    try {
      const body = serialize([...latest.current.values()])
      if (fallback.save(body)) sessionStorage.removeItem(slot)
      else sessionStorage.setItem(slot, body)
      setTabOnly(true)
      warn(false)
    } catch { warn(true) }
  }
  function persist(copy: LocalDraft) {
    if (tabOnly) { keepTab(); return }
    setPending(n => n + 1)
    const body = scoped ? '' : serialize([...latest.current.values()])
    void keep_draft(bucket, copy.base_id, copy.chapter, copy.id)
      .then(() => fallback.cache(body))
      .catch(keepTab).finally(() => setPending(n => n - 1))
  }
  function change(chapter: Chapter) {
    const records = latest.current
    const id = records.get(chapter.id)?.id ?? crypto.randomUUID()
    const copy = { id, project_id: bucket, base_id: candidate.revision_id, chapter }
    records.set(chapter.id, copy)
    setDrafts([...records.values()])
    setFailed(false)
    persist(copy)
  }
  function retry() {
    warn(false)
    for (const copy of latest.current.values()) persist(copy)
  }
  function clear() {
    if (!scoped) {
      try {
        sessionStorage.removeItem(slot)
        fallback.cache('')
        const backup = fallback.read()
        if (backup) fallback.forget(backup.body)
      } catch { /* Storage was disabled. */ }
    }
    for (const copy of latest.current.values()) void forgetDraft(copy).catch(() => {})
  }
  return { chapters, changed, change, clear, empty, retry, failed, setFailed,
    loaded: !!drafts, tabOnly, pending: pending > 0, unavailable }
}
