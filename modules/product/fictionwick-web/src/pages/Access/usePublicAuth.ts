import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { ApiError } from '../../services/client'
import { authOptions } from '../../services/publicAuth'
import { takeReturn } from '../../stores/publicAuth'
import type { AuthOptions, GoogleIntent } from '../../types/publicAuth'

const messages: Record<string, [string, string]> = {
  AUTH_INVALID: ['验证码有误，请在本页核对后再试。', 'Check the code and try again on this page.'],
  AUTH_CANCELLED: ['已取消登录，你可以选择其他方式。', 'Sign-in cancelled. You can choose another method.'],
  ACCOUNT_CONFLICT: ['请先登录原账号，再到账号与安全中绑定。', 'Sign in to your original account first, then link it in Account & security.'],
  UNAUTHORIZED: ['登录已失效，请重新登录。', 'Your session expired. Sign in again.'],
  FORBIDDEN: ['当前请求被拒绝，请先重新验证原账号或改用其他方式。', 'Request refused. Verify your original account again or try another method.'],
  PREVIEW_REQUIRED: ['请从获准的设备重新进入私测。', 'Reopen the preview on an approved device.'],
  FLOW_EXPIRED: ['验证已过期。请回到原浏览器，从本页重新开始。', 'Verification expired. Start again on this page in the original browser.'],
  NOT_SENT: ['请求未发出。请更新浏览器或改用可用的密码登录。', 'Request not sent. Update your browser or use a password if available.'],
  MAIL_UNKNOWN: ['无法确认发码结果。请先查看邮箱，稍后再手动重试。', 'We can’t confirm the code request. Check your inbox before trying again later.'],
  RESULT_UNKNOWN: ['暂时无法确认结果，请重新验证。', 'We can’t confirm the result. Verify again.'],
  CHECK_LOGIN: ['无法确认结果，请重新登录后核对。', 'We can’t confirm the result. Sign in again to check.'],
  CHECK_PASSWORD: ['无法确认密码是否已保存，请用新密码或验证码重新登录后核对。', 'We can’t confirm whether the password was saved. Sign in with your new password or an email code to check.'],
  CONFLICT: ['验证状态有变化，请回到原页重新核对。', 'Verification changed. Return to the original page and check again.'],
  MAIL_UNAVAILABLE: ['暂时无法发送验证码，请稍后重试。', 'We can’t send a code right now. Try again later.'],
  REGISTRATION_CLOSED: ['暂未开放注册，请返回登录。', 'Registration is closed. Return to sign-in.'],
  GOOGLE_DISABLED: ['该登录方式暂不可用，请换一种方式。', 'This sign-in method is unavailable. Choose another one.'],
  LIMIT: ['尝试过于频繁，请稍后再试。', 'Too many attempts. Try again later.'],
  UNAVAILABLE: ['暂时无法确认结果，请稍后重试。', 'We couldn’t confirm the result. Please try again later.'],
  VALIDATION_ERROR: ['请核对输入的内容。', 'Check the details you entered.'],
  ADDRESS: ['请求未发出，请输入有效的邮箱地址。', 'Request not sent. Enter a valid email address.'],
  PROOF: ['请求未发出，请输入原账号密码。', 'Request not sent. Enter your current password.'],
  MISMATCH: ['两次输入的新密码不一致。', 'The new passwords don’t match.'],
  PASSWORD_BLANK: ['新密码不能全是空白字符。', 'The new password can’t contain only whitespace.'],
  PASSWORD_SHORT: ['新密码至少需要 15 个字符（按 Unicode 码点计）。', 'Use at least 15 characters (Unicode code points).'],
  LENGTH: ['新密码不能超过 72 个 UTF-8 字节。', 'The new password must be at most 72 UTF-8 bytes.'],
  EXPIRED: ['验证已过期，请重新开始。', 'Verification expired. Start again.'],
}

export function authMessage(code: string, t: (zh: string, en: string) => string) {
  return code ? t(...(messages[code] || messages.UNAVAILABLE)) : ''
}

export function useAuthOptions(personal: boolean, ready = true) {
  const [options, show] = useState<AuthOptions>()
  const [failed, fail] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    if (!ready) return
    const ctrl = new AbortController()
    authOptions(ctrl.signal, personal).then(value => {
      if (!ctrl.signal.aborted) show(value)
    }).catch(error => {
      if (!ctrl.signal.aborted) fail(error instanceof ApiError ? error.code : 'UNAVAILABLE')
    })
    return () => ctrl.abort()
  }, [personal, ready, version])

  function reload() {
    show(undefined)
    fail('')
    refresh(n => n + 1)
  }
  return { options, failed, reload }
}

// One in-flight operation per visible form. Replies from a retired step
// cannot update a different purpose or a future author's session.
export function useAuthAction() {
  const [busy, wait] = useState(false)
  const [problem, warn] = useState('')
  const active = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => active.current?.abort(), [])
  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return
    const ctrl = new AbortController()
    active.current = ctrl
    wait(true)
    warn('')
    try { await work(ctrl.signal) }
    catch (error) {
      if (!ctrl.signal.aborted) warn(error instanceof ApiError ? error.code : 'UNAVAILABLE')
    } finally {
      if (!ctrl.signal.aborted) {
        active.current = null
        wait(false)
      }
    }
  }
  function stop() {
    active.current?.abort()
    active.current = null
    wait(false)
    warn('')
  }
  return { run, busy, problem, warn, stop }
}

export function useGoogleReturn(personal: boolean, ready: boolean,
  resume: (intent: GoogleIntent | 'expired') => void) {
  const [checking, check] = useState(true)
  const onReturn = useEffectEvent(resume)
  useEffect(() => {
    if (!ready) return
    let live = true
    void takeReturn(personal).then(intent => {
      if (!live) return
      if (intent) onReturn(intent)
      check(false)
    })
    return () => { live = false }
  }, [personal, ready])
  return checking
}
