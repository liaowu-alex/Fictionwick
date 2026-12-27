import { privateApproval, type PrivateRun } from '../services/projects'
import type { Job } from '../types/jobs'
import { notes } from '../utils/requests'
import { activeAccess } from './access'

const text = new TextEncoder()
type Approval = ReturnType<typeof privateApproval>

// The verified author's vault supplies the key. Bind each ciphertext to one
// project and accepted job, including when two tabs share the same origin.
function binding(namespace: string, project: string, id: string) {
  return text.encode(JSON.stringify(['talewick.scoped.continuation.v1', namespace, project, id]))
}

async function slot(data: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest('SHA-256', data)
  return 'talewick.scoped.continuation.' + Array.from(new Uint8Array(digest)).join('-')
}

export async function rememberContinuation(project: string, id: string, run: PrivateRun) {
  const access = activeAccess()
  if (access?.role !== 'author' || !run.continuation_id) return
  const approval = JSON.stringify(privateApproval(run))
  notes(project).set('continuation.' + id, approval)
  // An accepted job stays accepted even if storage is unavailable.
  if (access.vault) {
    try {
      const { key, namespace } = access.vault
      const additionalData = binding(namespace, project, id)
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const [name, bytes] = await Promise.all([
        slot(additionalData),
        crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, text.encode(approval)),
      ])
      if (access === activeAccess()) localStorage.setItem(name, JSON.stringify([...iv, ...new Uint8Array(bytes)]))
      return
    } catch { /* The in-memory copy remains usable in this tab. */ }
  }
  return '任务已受理，但无法保存确认单引用。关闭此页后可能无法继续已暂停的任务。'
}

function canHaveApproval(job: Job) {
  return job.mode === 'demo' && ['discuss', 'plan', 'chapter'].includes(job.scope)
}

// Only called on explicit resume. API-008 still verifies the original approval
// against the current task, permissions, routes and budget.
export async function recallContinuation(job: Job): Promise<Approval | undefined> {
  const access = activeAccess()
  if (access?.role !== 'author' || !canHaveApproval(job)) return
  const cached = notes(job.project_id).get('continuation.' + job.id)
  if (cached) return JSON.parse(cached)
  if (!access.vault) return
  const { key, namespace } = access.vault
  const additionalData = binding(namespace, job.project_id, job.id)
  const name = await slot(additionalData)
  let stored
  try { stored = localStorage.getItem(name) } catch { return }
  if (!stored) return
  try {
    const bytes = new Uint8Array(JSON.parse(stored))
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData },
      key, bytes.slice(12))
    return JSON.parse(new TextDecoder().decode(plain))
  } catch {
    throw new Error('无法核实本次任务的原确认单。')
  }
}

export async function forgetContinuation(job: Job) {
  const access = activeAccess()
  if (access?.role !== 'author' || !canHaveApproval(job)) return
  notes(job.project_id).set('continuation.' + job.id, '')
  if (!access.vault) return
  try {
    const name = await slot(binding(access.vault.namespace, job.project_id, job.id))
    if (access === activeAccess()) localStorage.removeItem(name)
  } catch { /* The server also rejects resuming a terminal job. */ }
}
