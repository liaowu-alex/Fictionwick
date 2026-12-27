import { activeAccess, type Access } from '../stores/access'
import { prepareDrafts } from '../stores/scopedDrafts'
import { signedAuthor } from '../pages/Access/authorSession'
import { checkService, readWorkspace } from '../services/workspaces'
import { ApiError } from '../services/client'
import type { Workspace } from '../types/workspace'

type Entry = { data: Workspace; error?: never } | { error: unknown; data?: never }

// Only the first workspace of this exact, newly opened session may consume
// the service check performed during sign-in. Never share it by account ID.
const checked = new WeakSet<Access>()
export function checkedAtSignIn(owner: Access) {
  checked.add(owner)
  // An interrupted login navigation must not waive a later service check.
  window.setTimeout(() => checked.delete(owner), 5000)
}

// React can retry the target route while the current page is still visible.
// Share only its outstanding read. Do not keep project snapshots for back/forward.
let pending: {
  key: string; project?: string; owner: ReturnType<typeof activeAccess>
  author?: ReturnType<typeof signedAuthor>; result: Promise<Entry>
} | undefined

export function workspaceEntry(key: string, project?: string) {
  const owner = activeAccess()
  const author = owner ? undefined : signedAuthor()
  if (pending && pending.key === key && pending.project === project &&
      pending.owner === owner && pending.author === author) return pending.result
  const ready = owner && checked.delete(owner) ? Promise.resolve() : checkService()
  const result: Promise<Entry> = ready.then(async () => {
    if (owner !== activeAccess() || (!owner && author !== signedAuthor())) {
      throw new ApiError('请重新验证身份。', 'UNAUTHORIZED')
    }
    const data = await readWorkspace(project)
    if (owner) await prepareDrafts(owner, data)
    if (owner !== activeAccess()) throw new ApiError('请重新验证身份。', 'UNAUTHORIZED')
    return { data }
  }).catch((error: unknown) => ({ error }))
  pending = { key, project, owner, author, result }
  // An abandoned navigation might never commit.
  void result.then(() => window.setTimeout(() => releaseEntry(result), 5000))
  return result
}

export function releaseEntry(result: Promise<Entry>) {
  if (pending?.result === result) pending = undefined
}
