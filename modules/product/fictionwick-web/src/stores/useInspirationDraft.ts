import { useCallback, useRef, useState } from 'react'
import { useLanguage } from '../i18n'
import { usePreferences } from '../pages/Profile/preferences'
import { readSkills } from '../pages/Skills/skillCatalog'
import { preferenceSkills } from './writingDefaults'
import { draftOwner, notes } from '../utils/requests'
import { skillReference, validReferences, withoutSent, type Inspiration } from './inspirations'

const key = 'inspirationDraft.v1'

export function readReferences(project?: string) {
  const items: unknown = JSON.parse(notes(project).get(key) || '[]')
  if (!validReferences(items)) throw new Error('请检查草稿中的附件。')
  return items
}
export function writeReferences(project: string | undefined, items: Inspiration[]) {
  notes(project).set(key, items.length ? JSON.stringify(items) : '')
}

export function transferReferences(project: string, items: Inspiration[]) {
  if (!items.length) return
  writeReferences(project, items)
  const source = readReferences()
  writeReferences(undefined, withoutSent(source, items))
}

type Panel = { kind: 'collect'; text: string; summary: string } | { kind: 'browse' } | { kind: 'skills' }
type TrialRefs = { items: Inspiration[]; save: (items: Inspiration[]) => boolean }

export function useInspirationDraft(project?: string, trial?: TrialRefs, newStory = false) {
  // The full skill library can return to an active batch instead of the ordinary chat.
  const batchTarget = useRef<((items: Inspiration[]) => boolean) | null>(null)
  const [panel, show] = useState<Panel>()
  const [warning, warn] = useState(false)
  const [cached, set] = useState(() => {
    try { return trial ? [] : readReferences(project) } catch { return [] }
  })
  const owner = draftOwner()
  // Preferences are a removable preview. Never put them into another account's
  // draft, a trial, or a manuscript just because its author started typing.
  const { prefs } = usePreferences()
  const { english } = useLanguage()
  const [dismissed, dismiss] = useState<string[]>([])
  const manual = trial?.items ?? cached
  const suggest = newStory && owner && !project && !trial
  const personal = suggest && prefs.defaultSkill
    ? readSkills()?.find(skill => skill.id === prefs.defaultSkill) : undefined
  const suggested = suggest ? preferenceSkills(prefs, english, personal).map(skillReference)
    .filter(item => validReferences([item]) && !dismissed.includes(item.id) &&
      !manual.some(other => other.id === item.id)) : []
  const references = suggested.length ? [...manual, ...suggested] : manual
  function replace(items: Inspiration[]) {
    if (owner !== draftOwner()) return false
    try {
      if (trial) {
        const ok = trial.save(items)
        warn(!ok)
        return ok
      }
      const chosen = items.filter(item => !suggested.includes(item))
      writeReferences(project, chosen)
      set(chosen)
      // Removing a manually chosen copy must also dismiss its default twin.
      const removed = references.filter(item => item.skill && !items.some(next => next.id === item.id))
      if (removed.length) dismiss(ids => [...ids, ...removed.map(item => item.id)])
      warn(false)
      return true
    } catch {
      warn(true)
      return false
    }
  }
  // Recovery can complete after the author has already added other references.
  const clear = useCallback((sent: Inspiration[]) => {
    if (!sent.length || owner !== draftOwner()) return
    try {
      const prior = readReferences(project)
      writeReferences(project, withoutSent(prior, sent))
      set(current => withoutSent(current, sent))
    } catch { warn(true) }
  }, [owner, project])
  return {
    panel, references, manual, warning, replace, batchTarget,
    clear: trial ? (sent: Inspiration[]) => trial.save(withoutSent(references, sent)) : clear,
    skills: () => show({ kind: 'skills' }),
    attach: (items: Inspiration[]) => {
      if (!validReferences(items)) { warn(true); return false }
      const combined = new Map([...references, ...items].map(item => [item.id, item]))
      return replace([...combined.values()])
    },
    browse: () => show({ kind: 'browse' }),
    collect: (text: string, summary = '') => show({ kind: 'collect', text, summary }),
    close: () => show(undefined),
  }
}
