import type { Inspiration } from './inspirations'
import { activeAccess, hasRole, scoped } from './access'
import { notes } from '../utils/requests'
import { signedAuthor } from '../pages/Access/authorSession'

export type Destination = 'shelf' | 'studio' | 'write' | 'full'
export type TrialGroup = {
  body: string
  spoken?: string
  originalModes?: { id: string; mode: 'edit' | 'discuss' }[]
  common?: Inspiration[]
  deferred?: { id: string; note: string; own?: Inspiration[] }[]
  items: {
    id: string; start: number; end: number; text: string; instruction: string
    mode: 'edit' | 'discuss'
    own?: Inspiration[]
    references?: Inspiration[]
    context?: { start: number; end: number }
  }[]
}
export type TrialPassage = {
  start: number; end: number; text: string; mode: 'edit' | 'discuss'
  instruction: string; body: string
  context?: { start: number; end: number }
  draftOnly?: boolean
}
interface Request { destination: Destination; text: string }
interface Opening { text: string; references?: Inspiration[]; owner?: AbortSignal; projectId?: string; author?: string }

// Only an explicit click on the public page can supply a draft. Nothing from
// URLs, browser history or the login form can become manuscript content.
let waiting: Request | undefined
let opening: Opening | undefined
let passage: { projectId: string; author: string; selection?: TrialPassage; group?: TrialGroup } | undefined
export const studioPath = scoped ? '/scoped.html' : '/studio.html'
export function frontPath(pathname: string, search: string) {
  const params = new URLSearchParams(search)
  return (pathname === '/' || pathname === '/index.html') && !params.has('project_id') &&
    ['', 'sample', 'process'].includes(params.get('view') || '')
}
export function abandonEntry() { waiting = undefined; opening = undefined; passage = undefined }
export function waitingText() { return waiting?.text || pendingOpening()?.text || '' }
// A saved draft and a browser history entry never grant permission to send.
// Only this tab's fresh handoff to the same author can start a discussion.
export function pendingOpening(projectId?: string) {
  if (opening?.projectId !== projectId) return
  if (opening?.author && opening.author !== signedAuthor()) return
  if (scoped && (!hasRole('author') || opening?.owner !== activeAccess()?.controller.signal)) return
  return opening
}
export function consumeOpening(request: Opening) {
  if (pendingOpening(request.projectId) !== request) return false
  opening = undefined
  return true
}
// The first workspace navigation claims the handoff before it starts loading.
// Leaving that workspace, even while the first read is pending, cancels it.
export function takeTrialPassage(projectId?: string) {
  const request = passage
  passage = undefined
  if (request && request.projectId === projectId && request.author === signedAuthor()) return request
}
// A quoted request and the ordinary chat draft must never authorize each other.
export function continueTrial(projectId: string, reply: string, message: string, full: boolean, send: boolean,
  selection?: TrialPassage, group?: TrialGroup, references?: Inspiration[]) {
  abandonEntry()
  if (scoped) throw new Error('当前入口不支持访客创作。')
  const author = signedAuthor()
  if (!author || ((group || selection) && (send || full)) || (group && selection && !selection.draftOnly)) {
    throw new Error('请重新核对登录状态和选段。')
  }
  notes(projectId).set('trialReply', reply)
  if (message) notes(projectId).set('draft', message)
  if (selection || group) passage = { projectId, author, selection, group }
  else if (send && !full && (message.trim() || references?.length)) opening = { text: message, references, projectId, author }
  return studioPath + '?project_id=' + encodeURIComponent(projectId) + (full ? '&intent=full' : '')
}
export function enterStudio(destination: Destination, text = '') {
  abandonEntry()
  waiting = { destination, text }
  return scoped && !activeAccess() ? studioPath : finishEntry()
}

export function finishEntry() {
  const request = waiting
  abandonEntry()
  if (!request || (scoped && !hasRole('author'))) return studioPath
  const { destination, text } = request
  if (destination === 'shelf') return studioPath + '?view=shelf'
  if (text.trim()) {
    const store = notes()
    const draft = store.get('draft')
    if (destination === 'write') {
      // Preserve a different, unsent new-project draft in its own slot.
      if (!draft.trim()) store.set('draft', text)
      opening = { text, owner: activeAccess()?.controller.signal }
      return studioPath
    }
    if (draft.trim() && draft !== text) {
      store.set('draft', draft + '\n\n' + text)
      store.set('merged', 'yes')
      return studioPath
    }
    store.set('draft', text)
    store.set('merged', '')
    if (destination === 'full') return studioPath + '?intent=full'
  }
  return studioPath
}
