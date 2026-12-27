import axios from 'axios'
import { activeAccess, clearAccess, forgetEnvelope, release, scoped } from '../stores/access'
import { commissionScope } from '../types/liveCommission'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api'
if (baseURL !== '/api') throw new Error('请使用相对路径 /api')

export class ApiError extends Error {
  constructor(message: string, readonly code: string, readonly status?: number) {
    super(message)
  }
}

export const client = axios.create({
  baseURL,
  // The standalone guest preview never forwards a request to an API.
  adapter: async () => { throw new ApiError('Open the web studio to use online features.', 'OFFLINE_PREVIEW') },
  timeout: Number(import.meta.env.VITE_HTTP_TIMEOUT_MS) || 10000,
  allowAbsoluteUrls: false,
})

function mailStep(url: string, data: Record<string, unknown>, personal: boolean) {
  const { purpose, step } = data
  if (typeof purpose !== 'string' || !(personal ? ['bind', 'setup'] :
    ['login', 'register', 'reset', 'google_email']).includes(purpose)) return false
  const keys = ['request_id', 'page_id']
  const address = purpose === 'setup' ? [] : ['email']
  if (url === '/auth/codes') {
    keys.push(...address)
    if (purpose === 'register') keys.push('privacy_version')
    if (purpose === 'bind') keys.push('proof')
    if ('previous_id' in data) keys.push('previous_id')
  } else if (step === 'cancel') keys.push('step', 'challenge_id')
  else if (step === 'verify') keys.push('step', 'challenge_id', 'code', ...address)
  else if (step === 'password' && ['register', 'reset', 'setup'].includes(purpose)) {
    keys.push('step', 'grant', 'new_password')
  } else return false
  const confirm = step === 'password' || step === 'verify' && purpose === 'bind'
  return (!confirm || data.confirm === true) && Object.keys(data).length === keys.length + (confirm ? 2 : 1) &&
    keys.every(key => typeof data[key] === 'string' && data[key].length > 0)
}

// The anonymous flow cookie grants no workspace permissions. In particular
// a bind, including the first finish without confirm_bind, always needs scope.
function anonymousStep(method?: string, url?: string, data?: Record<string, unknown>) {
  if (!release || activeAccess()) return false
  if (method === 'get') return url === '/auth/options' && data === undefined
  if (method !== 'post' || !data || typeof data.request_id !== 'string' || !data.request_id.trim()) return false
  if (url === '/auth/codes' || url === '/auth/verify') {
    return mailStep(url, data, false)
  }
  if (url === '/auth/google/start') return data.intent === 'login' || data.intent === 'register'
  return url === '/auth/google/finish' && Object.keys(data).length === 1
}

client.interceptors.request.use(config => {
  config.headers.set('X-Talewick', 'studio')
  if (scoped && config.url === '/sessions') {
    const action = config.data?.action
    const hasScope = !!config.headers.get('X-Session-Scope')
    if (config.method !== 'post' || config.params || !['current', 'open', 'close'].includes(action) ||
        (action === 'close') !== hasScope) throw new ApiError('请重新验证身份。', 'UNAUTHORIZED')
    return config
  }
  if (scoped) {
    if (!config.params && !config.headers.has('X-Session-Scope') &&
        anonymousStep(config.method, config.url, config.data)) return config
    const access = activeAccess()
    if (!access || (config.headers.has('X-Session-Scope') && config.headers.get('X-Session-Scope') !== access.scope_key)) throw new ApiError('请重新验证身份。', 'UNAUTHORIZED')
    if (config.url === '/auth/codes' || config.url === '/auth/verify') {
      if (!release || config.method !== 'post' || config.params || !config.data ||
          !config.headers.has('X-Session-Scope') || !mailStep(config.url, config.data, true)) {
        throw new ApiError('请重新验证身份。', 'UNAUTHORIZED')
      }
    }
    if (release && config.url?.startsWith('/models/')) {
      throw new ApiError('找不到此入口。', 'NOT_FOUND')
    }
    const { action, mode, grant, redo_of } = config.data ?? {}
    const commission = release && access.role === 'author' && config.url === '/jobs' && config.method === 'post' &&
      (action === 'start' || action === 'resume') && mode === 'live' && !redo_of &&
      grant?.scope === 'full' && grant.confirm_live === true && Number.isInteger(grant.config_version) &&
      typeof grant.cap_cny === 'string' && JSON.stringify(grant.send) === JSON.stringify(commissionScope)
    if (config.url === '/models/test' || ((mode === 'live' || grant?.confirm_live) && !commission) ||
        ['credential', 'remove_credential'].includes(config.data?.change?.kind)) {
      throw new ApiError('隔离工作台只允许本机演示。', 'FORBIDDEN')
    }
    config.headers.set('X-Session-Scope', access.scope_key)
    const signal = access.controller.signal
    config.signal = config.signal ? AbortSignal.any([config.signal as AbortSignal, signal]) : signal
  }
  return config
})

function failure(body: { success?: boolean; error?: string; error_code?: string } | undefined, status?: number) {
  if (body?.success === false && typeof body.error === 'string' && body.error_code) {
    return new ApiError(body.error, body.error_code, status)
  }
  return new ApiError(release ? '暂时无法连接工作区，请稍后重试。' : '暂时无法连接本机服务，请检查服务后重试。', 'UNAVAILABLE', status)
}

function authRequest(url?: string) {
  return release && (url === '/sessions' || url?.startsWith('/auth/'))
}

const authStatuses: Record<string, number> = {
  AUTH_INVALID: 400, FLOW_EXPIRED: 400, VALIDATION_ERROR: 400, UNAUTHORIZED: 401,
  PREVIEW_REQUIRED: 403, FORBIDDEN: 403, REGISTRATION_CLOSED: 403, GOOGLE_DISABLED: 403,
  NOT_FOUND: 404, ACCOUNT_CONFLICT: 409, CONFLICT: 409, AUTH_CANCELLED: 409, LIMIT: 429,
  MAIL_UNAVAILABLE: 503, MAIL_UNKNOWN: 503, UNAVAILABLE: 503,
}

function unknownReply() {
  return new ApiError('暂时无法确认结果。', 'RESULT_UNKNOWN')
}

client.interceptors.response.use(response => {
  if (scoped && response.config.url !== '/sessions' &&
      (response.config.headers.get('X-Session-Scope') || undefined) !== activeAccess()?.scope_key) {
    throw new ApiError('请重新验证身份。', 'UNAUTHORIZED')
  }
  if (authRequest(response.config.url)) {
    const body = response.data
    if (!/^application\/json(?:;|$)/i.test(String(response.headers['content-type'])) ||
        response.status !== (response.config.url === '/auth/codes' ? 202 : 200) ||
        body?.success !== true || body.error !== null || body.error_code !== null || body.message !== 'ok' ||
        !body.data || typeof body.data !== 'object' || Array.isArray(body.data)) throw unknownReply()
  }
  if (response.config.responseType === 'blob') return response.data
  const body = response.data
  if (body?.success !== true || body.message !== 'ok' || !body.data) throw failure(body, response.status)
  return body.data
}, error => {
  const access = activeAccess()
  if (error.config?.url === '/live-commission' && error.response?.status === 404) {
    return Promise.reject(new ApiError('本服务未开放真实委托。', 'NOT_FOUND'))
  }
  if (access && error.response?.status === 401 &&
      error.config?.headers?.get('X-Session-Scope') === access.scope_key) {
    forgetEnvelope(access)
    clearAccess()
  }
  if (authRequest(error.config?.url)) {
    const body = error.response?.data
    if (!/^application\/json(?:;|$)/i.test(String(error.response?.headers?.['content-type'])) ||
        body?.success !== false || body.data !== null || body.message !== null ||
        typeof body.error !== 'string' || typeof body.error_code !== 'string' ||
        authStatuses[body.error_code] !== error.response.status) return Promise.reject(unknownReply())
  }
  return Promise.reject(error instanceof ApiError ? error : failure(error.response?.data, error.response?.status))
})
