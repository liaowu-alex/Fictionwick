import { activeAccess } from '../stores/access'
import type { AuthOptions, AuthResult, Challenge, GoogleIntent, PasswordPurpose, Purpose } from '../types/publicAuth'
import { ApiError, client } from './client'

function required(ok: unknown): asserts ok {
  if (!ok) throw new ApiError('暂时无法确认结果。', 'RESULT_UNKNOWN', 200)
}

function scopedRequest(signal: AbortSignal, bind = false) {
  const owner = activeAccess()
  if (signal.aborted || bind !== !!owner) throw new ApiError('请重新登录。', 'UNAUTHORIZED')
  return { signal, headers: owner ? { 'X-Session-Scope': owner.scope_key } : undefined }
}

export async function authOptions(signal: AbortSignal, personal: boolean,
  unlock?: (salt: Uint8Array<ArrayBuffer>) => Promise<void>) {
  try {
    const value = await client.get<never, AuthOptions & { draft_salt?: string }>('/auth/options', scopedRequest(signal, personal))
    const { password, email, register, google, methods, privacy_version, live_actions } = value
    required([password, email, register, google].every(flag => typeof flag === 'boolean') &&
      Array.isArray(live_actions) && (!register || (typeof privacy_version === 'string' && privacy_version.trim())))
    required(personal ? methods && typeof methods.invited === 'boolean' && typeof methods.password === 'boolean' && typeof methods.google === 'boolean' &&
      (methods.email_masked === null || typeof methods.email_masked === 'string') : methods === null)
    if (personal) {
      required(typeof value.draft_salt === 'string' && /^[0-9a-f]{64}$/.test(value.draft_salt))
      if (unlock && !signal.aborted) {
        const salt = Uint8Array.from(value.draft_salt.match(/../g)!, pair => parseInt(pair, 16))
        delete value.draft_salt
        try { await unlock(salt) } finally { salt.fill(0) }
      }
      delete value.draft_salt
    } else required(!('draft_salt' in value))
    return { password, email_password: value.email_password === true, email, register, google, methods, privacy_version, live_actions }
  } catch (error) {
    // The invited release predates API-022. Service errors must stay closed.
    if (!(error instanceof ApiError && error.status === 404 && error.code === 'NOT_FOUND')) throw error
    return { legacy: true, password: true, email_password: false, email: false, register: false, google: false,
      methods: null, privacy_version: '', live_actions: [] } satisfies AuthOptions
  }
}

export function flowId() {
  try {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
  } catch {
    throw new ApiError('浏览器无法生成请求编号。', 'NOT_SENT')
  }
}

type MailRequest = { page_id: string } & (
  | { purpose: 'setup'; email?: never }
  | { purpose: Exclude<Purpose, 'setup'>; email: string }
)

function personal(purpose: Purpose) {
  return purpose === 'bind' || purpose === 'setup'
}

export async function requestCode(fields: MailRequest & {
  privacy_version?: string; proof?: string; previous_id?: string
}, signal: AbortSignal) {
  const challenge = await client.post<never, Challenge>('/auth/codes', {
    request_id: flowId(), ...fields,
  }, scopedRequest(signal, personal(fields.purpose)))
  required(typeof challenge.challenge_id === 'string' && challenge.challenge_id.trim() &&
    Number.isSafeInteger(challenge.expires_in_s) && challenge.expires_in_s > 0 &&
    Number.isSafeInteger(challenge.retry_after_s) && challenge.retry_after_s >= 0 &&
    Object.keys(challenge).length === 3)
  return challenge
}

function validated(reply: AuthResult, allowed: string[]) {
  required(allowed.includes(reply.result))
  if (reply.result === 'password_required') {
    required(typeof reply.grant === 'string' && reply.grant.trim() && reply.session === null &&
      Number.isSafeInteger(reply.expires_in_s) && reply.expires_in_s > 0 && reply.expires_in_s <= 300 &&
      Object.keys(reply).length === 4)
    return reply
  }
  required(Object.keys(reply).length === 2)
  if (reply.result === 'registered' || reply.result === 'signed_in') {
    required(reply.session?.active === true && reply.session.role === 'author' &&
      typeof reply.session.scope_key === 'string' && reply.session.scope_key.trim())
  } else required(reply.session === null)
  return reply
}

type VerifyStep =
  | MailRequest & { step: 'verify'; challenge_id: string; code: string; confirm?: true }
  | { page_id: string; purpose: PasswordPurpose; step: 'password'; grant: string; new_password: string; confirm: true }
  | { page_id: string; purpose: Purpose; step: 'cancel'; challenge_id: string }

export async function verifyCode(fields: VerifyStep, signal: AbortSignal) {
  const result = fields.step === 'cancel' ? 'cancelled' : fields.step === 'password'
    ? { register: 'registered', setup: 'password_set', reset: 'reset' }[fields.purpose]
    : { register: 'password_required', setup: 'password_required', reset: 'password_required',
      login: 'signed_in', bind: 'bound', google_email: 'google_ready' }[fields.purpose]
  const reply = await client.post<never, AuthResult>('/auth/verify', {
    request_id: flowId(), ...fields,
  }, scopedRequest(signal, personal(fields.purpose)))
  return validated(reply, [result])
}

export async function startGoogle(intent: GoogleIntent, signal: AbortSignal, privacy_version?: string) {
  const reply = await client.post<never, { authorization_url: string }>('/auth/google/start', {
    request_id: flowId(), intent, ...(intent === 'register' ? { privacy_version } : {}),
  }, scopedRequest(signal, intent === 'bind'))
  const address = new URL(reply.authorization_url)
  required(address.protocol === 'https:' && !address.username && !address.password && !address.hash)
  return address.href
}

export async function finishGoogle(intent: GoogleIntent, signal: AbortSignal, confirm = false) {
  required(!confirm || intent === 'bind')
  const reply = await client.post<never, AuthResult>('/auth/google/finish', {
    request_id: flowId(), ...(confirm ? { confirm_bind: true } : {}),
  }, scopedRequest(signal, intent === 'bind'))
  if (intent === 'bind') return validated(reply, [confirm ? 'bound' : 'confirm_bind'])
  return validated(reply, intent === 'register' ? ['registered', 'signed_in', 'verify_email'] : ['signed_in', 'verify_email'])
}
