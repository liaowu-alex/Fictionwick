import { notes } from '../utils/requests'
import { soloPrefix } from './access'
import type { Chapter, Project } from '../types/workspace'

export interface Pin {
  mode?: 'edit' | 'discuss'
  automatic?: boolean
  id: string
  revision: string
  signature?: string
  start: number
  end: number
}

// No manuscript excerpts or proposed wording are written to these preferences.
export function pinStore(project: string, chapter: string, temporary: boolean) {
  const prefs = notes(project)
  const field = 'pending-edits.' + chapter
  const local = soloPrefix + '.pins.' + project
  return {
    read(): Pin[] {
      const raw = temporary ? sessionStorage.getItem(local) : prefs.get(field)
      if (!raw) return []
      try {
        const values: Pin[] = JSON.parse(raw)
        return values.filter(p => typeof p?.revision === 'string' && Number.isSafeInteger(p.start) &&
          Number.isSafeInteger(p.end) && p.start >= 0 && p.end > p.start)
          .map(({ id, revision, signature, start, end, mode, automatic }) => ({
            automatic: automatic === true,
            mode: mode === 'discuss' ? 'discuss' : 'edit',
            id: typeof id === 'string' ? id : [revision, start, end].join('.'), revision, signature, start, end,
          }))
      } catch { return [] }
    },
    write(pins: Pin[]) {
      const value = pins.length ? JSON.stringify(pins) : ''
      if (temporary) {
        if (value) sessionStorage.setItem(local, value)
        else sessionStorage.removeItem(local)
      } else prefs.set(field, value)
    },
  }
}

export async function bodySignature(body: string) {
  if (!crypto.subtle) return
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

export function transferPins(id: string, chapter: string) {
  const source = pinStore('trial-' + id, '', true)
  const pins = source.read()
  if (!pins.length) return
  // The new editor checks each digest against the saved chapter before displaying it.
  const target = pinStore(id, chapter, false)
  const existing = target.read()
  target.write([...existing, ...pins.filter(pin => !existing.some(item => item.id === pin.id))])
  source.write([])
}

// A known accepted single-range candidate can move other marks by a precise amount.
// Only do so if the original chapter, replacement boundaries and saved result agree.
export async function carryOtherPins(project: Project, next: Project, candidateId: string) {
  const candidate = project.candidates.find(c => c.id === candidateId)
  const span = candidate?.span
  if (!span || candidate?.parent_candidate_id || project.id !== next.id ||
    candidate.base_id !== project.revision.id || next.revision.parent_id !== project.revision.id ||
    !next.candidates.some(c => c.id === candidateId && c.status === 'accepted')) return
  const read = (chapters: Chapter[]) => chapters.find(c => c.id === span.chapter_id)?.body
  const before = read(project.revision.chapters)
  const after = read(next.revision.chapters)
  if (!before || after === undefined || before.slice(span.start, span.end) !== span.text ||
    !after.startsWith(before.slice(0, span.start)) || !after.endsWith(before.slice(span.end)) ||
    after.length < before.length - span.text.length) return
  const storage = pinStore(project.id, span.chapter_id, false)
  if (!storage.read().length) return
  const [oldSignature, signature] = await Promise.all([bodySignature(before), bodySignature(after)])
  const items = storage.read()
  const shift = after.length - before.length
  storage.write(items.map(pin => {
    const valid = pin.signature ? pin.signature === oldSignature : pin.revision === project.revision.id
    if (!valid || pin.end > before.length ||
      (pin.start < span.end && pin.end > span.start)) return pin
    const delta = pin.start >= span.end ? shift : 0
    return { ...pin, revision: next.revision.id, signature, start: pin.start + delta, end: pin.end + delta }
  }))
}
