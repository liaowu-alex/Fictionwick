import { readWorkspace, saveWorkspace } from '../../services/workspaces'
import { validReferences, type Inspiration } from '../inspirations'
import { scoped, soloPrefix } from '../access'
import { studioPath, type TrialPassage } from '../entrance'
import type { Chapter } from '../../types/workspace'
import { signedAuthor } from '../../pages/Access/authorSession'
import { chapterName } from '../../components/Chapters/chapterName'

const slot = soloPrefix + '.trial.v1'
export type Trial = {
  seed: string; follow: string; full: boolean; id: string
  previewLanguage?: 'en'
  previewVersion?: 2
  startedAt?: string
  owner?: string; createRequest: string; saveRequest: string
  passage?: TrialPassage
  opinions?: { open: boolean; common?: Inspiration[]; shared?: { text: string; ids: string[] }; rows: { id: string; note: string; skip: boolean; own?: Inspiration[] }[] }
  chapter?: Chapter
  original?: Chapter
  manual?: boolean
  materialOnly?: boolean
  references?: Inspiration[]
  initialIdeas?: Inspiration[]
}

export function keepTrial(trial: Trial) {
  if (scoped) throw new Error('Guest writing is unavailable in this workspace.')
  const owner = signedAuthor()
  const skills = trial.initialIdeas?.some(item => item.skill) || trial.references?.some(item => item.skill)
  const hasNotes = trial.opinions?.common?.length || trial.opinions?.rows.some(row => row.own?.length)
  sessionStorage.setItem(slot, JSON.stringify((skills || hasNotes) && owner && !trial.owner ? { ...trial, owner } : trial))
}
export function clearTrial() {
  if (!scoped) sessionStorage.removeItem(slot)
}
export function freshTrial(seed = '', full = false): Trial {
  return { seed, full, previewLanguage: 'en', previewVersion: 2,
    startedAt: seed ? new Date().toISOString() : undefined, follow: '', id: crypto.randomUUID(),
    createRequest: crypto.randomUUID(), saveRequest: crypto.randomUUID() }
}
export function startTrial(seed: string, full: boolean, english = true) {
  const last = currentTrial()
  if (!last || last.seed !== seed) keepTrial({ ...freshTrial(seed, full), previewLanguage: english ? 'en' : undefined })
  else if (last.full !== full) keepTrial({ ...last, full })
  return studioPath
}

// The offsets are UTF-16 positions in this exact chapter, including repeated lines.
export function validPassage(quote: TrialPassage, body: string) {
  if (typeof body !== 'string' || body !== quote.body || typeof quote.text !== 'string' || !quote.text.trim() ||
      typeof quote.instruction !== 'string' || !['edit', 'discuss'].includes(quote.mode) ||
      !Number.isInteger(quote.start) || !Number.isInteger(quote.end) || quote.start < 0 ||
      quote.end > body.length || body.slice(quote.start, quote.end) !== quote.text) return false
  const { context } = quote
  return context === undefined || (!!context && quote.mode === 'edit' &&
    Number.isInteger(context.start) && context.start >= 0 && context.start <= quote.start &&
    Number.isInteger(context.end) && context.end >= quote.end && context.end <= body.length)
}
export function currentTrial(): Trial | undefined {
  if (scoped) return
  try {
    const item = JSON.parse(sessionStorage.getItem(slot) || 'null')
    if (!item || (item.owner && item.owner !== signedAuthor())) return
    if (typeof item.seed !== 'string' || typeof item.follow !== 'string' || typeof item.full !== 'boolean') return
    if (item.chapter && (typeof item.chapter.body !== 'string' || typeof item.chapter.title !== 'string')) return
    if (item.original && (typeof item.original.body !== 'string' || typeof item.original.title !== 'string')) delete item.original
    if (!validReferences(item.references)) delete item.references
    if (!validReferences(item.initialIdeas)) delete item.initialIdeas
    // A restored quotation is a draft only. Drop a broken range without losing the ordinary draft.
    const saved = item.opinions
    if (saved && (typeof saved.open !== 'boolean' || !Array.isArray(saved.rows) ||
      saved.rows.some((r: { id: string; note: string; skip: boolean }) => !r || typeof r.id !== 'string' ||
        typeof r.note !== 'string' || r.note.length > 1200 || typeof r.skip !== 'boolean'))) delete item.opinions
    const opinions = item.opinions as Trial['opinions']
    if (opinions) {
      if (!validReferences(opinions.common)) delete opinions.common
      for (const row of opinions.rows) if (!validReferences(row.own)) delete row.own
    }
    const shared = item.opinions?.shared
    if (shared && (typeof shared.text !== 'string' || shared.text.length > 18000 ||
      !Array.isArray(shared.ids) || shared.ids.some((id: unknown) => typeof id !== 'string'))) delete item.opinions.shared
    const quote = item.passage
    if (quote && (!item.seed || !validPassage(quote, item.chapter?.body ?? quote.body))) delete item.passage
    if ([item.id, item.createRequest, item.saveRequest].every(k => typeof k === 'string' && /^[0-9a-f-]{36}$/.test(k))) return item
  } catch { /* An unreadable preview cannot trigger work. */ }
}

// Only called after the visitor explicitly chooses to keep the passage. A reload, Back,
// or opening an authentication screen on its own never dispatches a write or a chat.
export async function retainTrial(trial: Trial, title: string, opening: string) {
  const owner = signedAuthor()
  const check = () => {
    const saved = currentTrial()
    if (!owner || scoped || owner !== signedAuthor() || saved?.id !== trial.id ||
        saved.saveRequest !== trial.saveRequest || saved.seed !== trial.seed) {
      throw new Error('Your draft or sign-in changed. Check your draft again.')
    }
  }
  check()
  keepTrial({ ...trial, owner })
  const space = await readWorkspace()
  check()
  if (!space.books.some(book => book.id === trial.id)) {
    await saveWorkspace(trial.id, space.version, { kind: 'create', title, idea: trial.seed }, trial.createRequest)
    check()
  }
  const { project, version } = await readWorkspace(trial.id)
  check()
  const chapter = project?.revision.chapters[0]
  if (!chapter || project?.idea !== trial.seed || project.title !== title) throw new Error('Your story changed. Check it in your library.')
  const chapterTitle = trial.chapter?.title ?? chapterName('', opening)
  // Resume an acknowledged save if the previous browser response was lost.
  if (!project.revision.initial_placeholder || chapter.body) {
    if (chapter.body === opening && chapter.title === chapterTitle && project.revision.chapters.length === 1) return chapter.id
    throw new Error('A newer draft is in your library. Your local draft is still in this tab.')
  }
  await saveWorkspace(trial.id, version, {
    kind: 'save_chapter', chapter: { ...chapter, title: chapterTitle, body: opening },
  }, trial.saveRequest)
  check()
  return chapter.id
}
