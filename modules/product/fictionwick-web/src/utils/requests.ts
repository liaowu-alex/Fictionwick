import { activeAccess, scoped, soloPrefix } from '../stores/access'
import { signedAuthor } from '../pages/Access/authorSession'
import { ApiError } from '../services/client'
import { apiErrorText, localErrorText, unknownResult } from './requestErrors'

export function explain(error: unknown) {
  if (error instanceof ApiError) return apiErrorText(error.code, error.message)
  return error instanceof Error ? localErrorText(error.message) : unknownResult
}

export function uncertain(error: unknown) {
  return error instanceof ApiError && ['UNAVAILABLE', 'INTERNAL_ERROR', 'TIMEOUT'].includes(error.code)
}

// An attachment can also be present in the retry envelope and the trial recap.
const attachmentFields = new Set(['inspirationDraft.v1', 'delivery', 'run', 'initialIdeas'])
export const draftOwner = () => scoped ? activeAccess() : signedAuthor()

// Local notes and unacknowledged requests belong to the selected book, never to the last open tab.
export function notes(project?: string) {
  if (scoped) {
    const cache = activeAccess()?.notes
    const prefix = JSON.stringify([project]) + '.'
    return {
      get(field: string) { return cache?.get(prefix + field) ?? '' },
      set(field: string, value: string) {
        if (cache !== activeAccess()?.notes) return
        if (value) cache?.set(prefix + field, value)
        else cache?.delete(prefix + field)
      },
    }
  }
  const key = soloPrefix + '.studio.' + (project ? 'book.' + project : 'new') + '.'
  const owner = signedAuthor() || 'visitor'
  const slot = (field: string) => key + (attachmentFields.has(field) ||
    field === 'edit-receipts' || field.startsWith('pending-edits.') ? JSON.stringify([owner, field]) : field)
  return {
    get(field: string) { return localStorage.getItem(slot(field)) ?? '' },
    set(field: string, value: string) {
      if (value) localStorage.setItem(slot(field), value)
      else localStorage.removeItem(slot(field))
    },
  }
}
