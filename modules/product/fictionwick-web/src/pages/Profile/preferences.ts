import { archiveSync, saveArchive } from '../../stores/archives'
import { notes } from '../../utils/requests'
import { useSyncExternalStore } from 'react'
import { accessChange, activeAccess, scoped, soloPrefix } from '../../stores/access'
import { signedAuthor } from '../Access/authorSession'

export interface Preferences {
  writingMode: 'discuss' | 'full'
  writingLanguage: 'auto' | 'zh' | 'en'
  writingLength: number
  directorStyle: 'auto' | 'brief' | 'guide' | 'analysis'
  writingInstructions: string
  defaultSkill: string
  ghost: boolean
  ghostDelay: number
  sendKey: 'enter' | 'mod'
  motion: 'full' | 'reduced' | 'off'
  sound: boolean
  lineHeight: 'compact' | 'normal' | 'relaxed'
  measure: 'narrow' | 'normal' | 'wide'
  rememberLayout: boolean
  startup: 'new' | 'recent'
  quiet: boolean
  showDots: boolean
  desktopAlert: boolean
  taskSound: boolean
  notifyReply: boolean
  notifyFull: boolean
  notifyAttention: boolean
  notifyFailure: boolean
}

export const defaults: Preferences = {
  writingMode: 'discuss', writingLanguage: 'auto', writingLength: 0, directorStyle: 'auto',
  writingInstructions: '', defaultSkill: '', ghost: true, ghostDelay: 15, sendKey: 'enter',
  motion: 'full', sound: true, lineHeight: 'normal', measure: 'normal', rememberLayout: true,
  startup: 'new', quiet: false, showDots: true, desktopAlert: false, taskSound: false,
  notifyReply: true, notifyFull: true, notifyAttention: true, notifyFailure: true,
}
const valid = {
  writingMode: ['discuss', 'full'], writingLanguage: ['auto', 'zh', 'en'],
  directorStyle: ['auto', 'brief', 'guide', 'analysis'], sendKey: ['enter', 'mod'],
  motion: ['full', 'reduced', 'off'], lineHeight: ['compact','normal','relaxed'],
  measure: ['narrow','normal','wide'], startup: ['new','recent'],
}
function readValues(raw: string | null | undefined) {
  const result = { ...defaults }
  if (!raw) return result
  try {
    const value = JSON.parse(raw)
    for (const k of Object.keys(defaults) as (keyof Preferences)[]) {
      const v = value?.[k]
      if (typeof v !== typeof defaults[k]) continue
      if (k in valid && !valid[k as keyof typeof valid].includes(v)) continue
      if (k === 'ghostDelay' && ![10, 15, 20, 30].includes(v)) continue
      if (k === 'writingLength' && (!Number.isSafeInteger(v) || v < 0 || v > 1000000)) continue
      if (k === 'writingInstructions' && v.length > 800) continue
      Object.assign(result, { [k]: v })
    }
  } catch { /* Ignore unreadable preference records without affecting the manuscript. */ }
  return result
}

const change = 'fictionwick:preferences'
const privateKey = 'writingPreferences.private.v1'
function key() {
  if (scoped) {
    const access = activeAccess()
    return access?.role === 'author' && access.layoutId ? 'fictionwick.settings.v1.' + access.layoutId : ''
  }
  const account = signedAuthor()
  return account ? soloPrefix + '.prototype.settings.v1.' + account : ''
}
let cache: { owner: string; access: ReturnType<typeof activeAccess>; value: Preferences } | undefined
if (typeof window !== 'undefined') window.addEventListener('fictionwick:preferences-loaded', () => { cache = undefined })
export function getPreferences(): Preferences {
  const owner = key()
  const access = activeAccess()
  if (!owner) { cache = undefined; return defaults }
  if (cache?.owner === owner && cache.access === access) return cache.value
  let value = { ...defaults }
  try {
    if (archiveSync) value = readValues(notes().get('preferences'))
    else value = readValues((scoped ? localStorage : sessionStorage).getItem(owner))
    if (scoped && !archiveSync) {
      const privateValues = readValues(access?.notes.get(privateKey))
      value.writingInstructions = privateValues.writingInstructions
      value.defaultSkill = privateValues.defaultSkill
    }
  } catch { /* Still allow access to the editor. */ }
  cache = { owner, access, value }
  return value
}
export function reduceMotion() {
  const mode = document.documentElement.dataset.motion
  return mode === 'reduced' || mode === 'off'
}

export function updatePreferences(patch: Partial<Preferences>) {
  const owner = key()
  if (!owner) return false
  const value = { ...getPreferences(), ...patch }
  const access = activeAccess()
  try {
    if (archiveSync) {
      notes().set('preferences', JSON.stringify(value))
      void saveArchive('preferences', value).then(saved => {
        if (!saved && activeAccess() === access) window.dispatchEvent(new Event('fictionwick:preference-error'))
      })
    } else if (scoped) {
      // Personal instructions and references stay with the current authenticated session.
      const { writingInstructions, defaultSkill, ...general } = value
      localStorage.setItem(owner, JSON.stringify(general))
      access?.notes.set(privateKey, JSON.stringify({ writingInstructions, defaultSkill }))
    } else sessionStorage.setItem(owner, JSON.stringify(value))
  } catch {
    window.dispatchEvent(new Event('fictionwick:preference-error'))
    return false
  }
  cache = { owner, access, value }
  window.dispatchEvent(new Event(change))
  return true
}

function subscribe(notify: () => void) {
  function reset() { cache = undefined; notify() }
  function sync(event: StorageEvent) {
    if (!archiveSync && scoped && (!event.key || event.key === key())) reset()
  }
  window.addEventListener(change, notify)
  window.addEventListener('fictionwick:preferences-loaded', reset)
  window.addEventListener('storage', sync)
  window.addEventListener('fictionwick:signout', reset)
  window.addEventListener(accessChange, reset)
  window.addEventListener('fictionwick:signin', reset)
  return () => {
    window.removeEventListener(change, notify)
    window.removeEventListener('fictionwick:preferences-loaded', reset)
    window.removeEventListener('storage', sync)
    window.removeEventListener('fictionwick:signout', reset)
    window.removeEventListener(accessChange, reset)
    window.removeEventListener('fictionwick:signin', reset)
  }
}

export function usePreferences() {
  const prefs = useSyncExternalStore(subscribe, getPreferences)
  const owner = key()
  const access = activeAccess()
  const update = (patch: Partial<Preferences>) =>
    owner === key() && access === activeAccess() && updatePreferences(patch)
  return { prefs, update }
}
