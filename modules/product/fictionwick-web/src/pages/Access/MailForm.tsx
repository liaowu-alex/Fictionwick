import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { RiArrowRightLine, RiEyeLine, RiEyeOffLine } from '@remixicon/react'
import { Button, Input } from '../../boardui'
import { useLanguage } from '../../i18n'
import { ApiError } from '../../services/client'
import { flowId, requestCode, verifyCode } from '../../services/publicAuth'
import { readSession } from '../../services/sessions'
import type { Challenge, Purpose } from '../../types/publicAuth'
import type { Session } from '../../stores/access'
import { authMessage, useAuthAction } from './usePublicAuth'

export function Password({ name, label, busy }: { name: string; label: string; busy: boolean }) {
  const { t } = useLanguage()
  const [visible, reveal] = useState(false)
  return <div className="loginSecret">
    <Input id={'author-' + name} type={visible ? 'text' : 'password'} name={name} readOnly={busy}
      required autoComplete={name === 'proof' ? 'current-password' : 'new-password'}
      aria-describedby={name === 'new_password' ? 'new-password-rules' : undefined}
      placeholder={name === 'repeat' ? t('再次输入新密码', 'Enter it again') : t('输入' + label, label)} />
    <Button type="button" disabled={busy} aria-controls={'author-' + name}
      aria-label={visible ? t('隐藏' + label, 'Hide ' + label) : t('显示' + label, 'Show ' + label)}
      onClick={() => reveal(!visible)}>
      {visible ? <RiEyeOffLine aria-hidden /> : <RiEyeLine aria-hidden />}
    </Button>
  </div>
}

function addressOf(text: string) {
  const parts = text.trim().split('@')
  if (parts.length !== 2 || !parts[0] || !parts[1] || /[\p{Cc}]/u.test(text) ||
      /[\s,;<>]/u.test(text.trim()) || /[:/?#%\\]/.test(parts[1])) return
  try {
    const domain = new URL('https://' + parts[1]).hostname
    if (domain && !domain.split('.').some(label => !label)) return parts[0] + '@' + domain
  } catch { /* An invalid IDNA label cannot be sent. */ }
}

type Receipt = Challenge & { page_id: string; email: string; received: number; grant?: string }
export type MailStage = 'request' | 'verify' | 'password'
interface MailProps {
  purpose: Purpose
  version?: string
  privacyNotice?: ReactNode
  registration?: { hint: string; start: () => void }
  enabled?: boolean
  cancel?: () => void
  restart: () => void
  complete: (session: Session | undefined, signal: AbortSignal) => void | Promise<void>
  disconnected?: () => void
  onStage?: (stage: MailStage) => void
}

function passwordProblem(password: string, repeat: string) {
  if (password !== repeat) return 'MISMATCH'
  if (!/\P{White_Space}/u.test(password)) return 'PASSWORD_BLANK'
  if (new TextEncoder().encode(password).length > 72) return 'LENGTH'
  if ([...password].length < 15) return 'PASSWORD_SHORT'
}

function NewPassword({ busy, changing }: { busy: boolean; changing: boolean }) {
  const { t } = useLanguage()
  return <div className="mailPassword">
    <p id="new-password-rules" className="mailNote">{t(
      '新密码至少 15 个字符（按 Unicode 码点计），最多 72 个 UTF-8 字节，不能全是空白字符。',
      'Use at least 15 characters (Unicode code points) and at most 72 UTF-8 bytes. Include at least one non-whitespace character.',
    )}</p>
    <label htmlFor="author-new_password">{t('新密码', 'New password')}</label>
    <Password name="new_password" label={t('新密码', 'New password')} busy={busy} />
    <label htmlFor="author-repeat">{t('确认新密码', 'Confirm new password')}</label>
    <Password name="repeat" label={t('第二次输入的密码', 'repeated password')} busy={busy} />
    {changing && <p className="mailNote">{t(
      '保存后，所有设备都要重新登录。付费委托会暂停。已交稿仍可处理，待补批的进度保留。继续付费前需重新确认。',
      'Saving signs you out on all devices and pauses paid tasks. You can still review delivered drafts. Pending approvals keep their progress. Confirm again before resuming paid work.',
    )}</p>}
  </div>
}

export function MailForm({ purpose, version, privacyNotice, registration, enabled = true, cancel, restart, complete, disconnected, onStage }: MailProps) {
  const { t } = useLanguage()
  const action = useAuthAction()
  const [address, edit] = useState('')
  const [receipt, accept] = useState<Receipt>()
  const [again, askAgain] = useState(false)
  const [elapsed, tick] = useState(0)
  const form = useRef<HTMLFormElement>(null)
  const bind = purpose === 'bind'
  const setup = purpose === 'setup'
  const personal = bind || setup
  const retry = Math.max(0, (receipt?.retry_after_s || 0) - elapsed)
  const stage = !receipt || again ? 'request' : receipt.grant ? 'password' : 'verify'
  const expiredFlow = action.problem === 'FLOW_EXPIRED'
  const loginFailed = purpose === 'login' && action.problem === 'AUTH_INVALID'
  const problem = loginFailed ? t('未能登录，请核对邮箱和本页的登录验证码。',
    'Couldn’t sign in. Check your email address and the sign-in code for this page.') : authMessage(action.problem, t)
  const closed = action.problem === 'REGISTRATION_CLOSED'
  const link = personal ? 'prefLink' : 'authorLink'
  const usage = {
    login: t('登录', 'sign-in'), register: t('注册', 'registration'), reset: t('找回', 'password reset'),
    setup: t('设密', 'password setup'), bind: t('绑定', 'linking'), google_email: t('邮箱验证', 'email verification'),
  }[purpose]

  function update(next?: Receipt) {
    form.current?.reset()
    tick(0)
    askAgain(false)
    accept(next)
    onStage?.(!next ? 'request' : next.grant ? 'password' : 'verify')
  }

  function abandon(close: boolean) {
    action.stop()
    update()
    if (receipt) {
      const { page_id, challenge_id } = receipt
      void verifyCode({ page_id, purpose, step: 'cancel', challenge_id }, AbortSignal.timeout(10000)).catch(() => {})
    }
    if (close) cancel?.()
  }

  function expired(item: Receipt) {
    return Date.now() - item.received >= item.expires_in_s * 1000
  }
  function expire() {
    update()
    action.warn('FLOW_EXPIRED')
  }
  const checkTime = useEffectEvent(() => {
    if (!receipt) return
    if (expired(receipt) && !action.busy) return expire()
    tick(Math.floor((Date.now() - receipt.received) / 1000))
  })
  const leave = useEffectEvent(() => {
    action.stop()
    update()
    edit('')
  })
  useEffect(() => {
    const clear = () => leave()
    window.addEventListener('pagehide', clear)
    window.addEventListener('popstate', clear)
    return () => {
      window.removeEventListener('pagehide', clear)
      window.removeEventListener('popstate', clear)
    }
  }, [])
  useEffect(() => {
    if (!receipt) return
    const check = () => checkTime()
    const timer = window.setInterval(check, 500)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [receipt])

  useLayoutEffect(() => {
    if (!personal) return
    const root = form.current!
    root.closest('.prefContent')?.scrollTo(0, 0)
    if (matchMedia('(pointer:fine)').matches) root.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
  }, [personal, receipt, again])

  function recipient(email: string) {
    return setup ? { purpose } as const : { purpose, email }
  }

  function send(email: string, proof?: string) {
    if (!enabled || retry) return
    void action.run(async signal => {
      const page_id = receipt?.page_id ?? flowId()
      try {
        const data = await requestCode({ ...recipient(email), page_id,
          ...(receipt ? { previous_id: receipt.challenge_id } : {}),
          ...(purpose === 'register' ? { privacy_version: version } : {}),
          ...(bind ? { proof } : {}),
        }, signal)
        if (!signal.aborted) update({ ...data, email, page_id, received: Date.now() })
      } catch (error) {
        if (signal.aborted) return
        const cause = error instanceof ApiError ? error.code : 'RESULT_UNKNOWN'
        const unknown = cause === 'MAIL_UNKNOWN' || cause === 'RESULT_UNKNOWN'
        if (unknown || cause === 'FLOW_EXPIRED' || cause === 'REGISTRATION_CLOSED') update()
        action.warn(unknown ? 'MAIL_UNKNOWN' : cause)
      }
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (action.busy || !enabled || expiredFlow || closed) return
    const target = event.currentTarget
    const fields = new FormData(target)
    if (!receipt || again) {
      const email = setup ? '' : addressOf(address)
      if (email === undefined) return action.warn('ADDRESS')
      const proof = bind ? String(fields.get('proof')) : undefined
      if (bind && !proof) return action.warn('PROOF')
      if (bind) target.reset()
      return send(email, proof)
    }
    if (expired(receipt)) return expire()
    const { page_id, challenge_id, grant } = receipt
    const code = String(fields.get('code'))
    const password = String(fields.get('new_password'))
    if (grant) {
      const issue = passwordProblem(password, String(fields.get('repeat')))
      if (issue) return action.warn(issue)
    } else {
      if (!/^[0-9]{6}$/.test(code)) return action.warn('AUTH_INVALID')
      target.reset()
    }
    void action.run(async signal => {
      try {
        const result = await verifyCode(grant && (purpose === 'register' || purpose === 'reset' || setup)
          ? { purpose, page_id, step: 'password', grant, new_password: password, confirm: true }
          : { ...recipient(receipt.email), page_id, step: 'verify', code, challenge_id, ...(bind ? { confirm: true } : {}) },
        signal)
        if (signal.aborted) return
        if (result.result === 'password_required') {
          edit('')
          update({ page_id, challenge_id, email: '', retry_after_s: 0, received: Date.now(),
            grant: result.grant, expires_in_s: result.expires_in_s })
          return
        }
        target.reset()
        await complete(result.session ?? undefined, signal)
        if (!signal.aborted) update()
      } catch (error) {
        if (signal.aborted) return
        const cause = error instanceof ApiError ? error.code : 'RESULT_UNKNOWN'
        if (cause === 'RESULT_UNKNOWN') {
          update()
          if (purpose === 'login' || grant && purpose === 'register') {
            // current cannot attribute a cookie to this submission. Never transfer the opening on this read.
            await readSession(undefined, signal).catch(() => undefined)
            if (!signal.aborted) action.warn('CHECK_LOGIN')
          } else if (bind || setup && grant) disconnected?.()
          else action.warn(grant ? 'CHECK_PASSWORD' : 'RESULT_UNKNOWN')
          return
        }
        if (cause === 'FLOW_EXPIRED' || cause === 'ACCOUNT_CONFLICT' || cause === 'REGISTRATION_CLOSED' ||
            cause === 'CONFLICT' || cause === 'FORBIDDEN' || cause === 'PREVIEW_REQUIRED' ||
            grant && cause === 'AUTH_INVALID') update()
        action.warn(grant && cause === 'AUTH_INVALID' ? 'FLOW_EXPIRED' : cause)
      }
    })
  }

  const label = stage === 'password' ? purpose === 'register' ? t('完成注册', 'Create account') :
    t('保存并重新登录', 'Save and sign in again') : stage === 'verify' ? {
      login: t('验证并登录', 'Verify and sign in'), register: t('验证并设置密码', 'Verify email'),
      reset: t('验证并重设密码', 'Verify reset code'), setup: t('验证本人邮箱', 'Verify email'),
      bind: t('确认绑定', 'Confirm link'), google_email: t('验证并继续', 'Verify and continue'),
    }[purpose] : t('发送' + usage + '验证码', 'Send ' + usage + ' code')
  const proofLabel = t('原账号密码', 'Current password')
  const reason = purpose === 'register' && !enabled ? 'privacy-requirement' : undefined
  const back = bind ? t('取消绑定', 'Cancel') : t('取消', 'Cancel')
  return <form className="mailForm" ref={form} aria-busy={action.busy} onSubmit={submit} noValidate autoComplete="off"
    onInput={() => { if (!expiredFlow && !closed) action.warn('') }}>
    {stage === 'password' ? <NewPassword busy={action.busy} changing={purpose !== 'register'} /> :
      !receipt || again ? <>
        {privacyNotice}
        {!setup && <>
          <div className="authorEmailTop">
            <label htmlFor="author-email">{t('邮箱', 'Email')}</label>
          </div>
          <Input id="author-email" name="email" inputMode="email" autoComplete="email" autoCapitalize="none"
            aria-describedby={reason} value={address} onChange={event => edit(event.target.value)} spellCheck={false}
            required placeholder={t('输入邮箱地址', 'Enter your email')} readOnly={action.busy || again}
            onPaste={event => {
              if (/[\p{Cc}]/u.test(event.clipboardData.getData('text'))) {
                event.preventDefault()
                action.warn('ADDRESS')
              }
            }} />
        </>}
        {bind && <>
          <label htmlFor="author-proof">{proofLabel}</label>
          <Password name="proof" label={proofLabel} busy={action.busy} />
        </>}
      </> : <div key={receipt.challenge_id}>
        <p className="mailNote">{t('请求已受理，请查看收件箱。验证码仅可在本页用于' + usage + '。',
          'Request accepted. Check your inbox. Use this code only on this page for ' + usage + '.')}</p>
        <div className="authorEmailTop">
          <label htmlFor="mail-code">{t(usage + '验证码', 'Verification code')}</label>
          {!setup && <Button type="button" className={link} onClick={() => abandon(false)}>{t('更换邮箱', 'Change email')}</Button>}
        </div>
        <Input id="mail-code" name="code" inputMode="numeric" maxLength={6} required
          autoComplete="one-time-code" placeholder={t('输入 6 位验证码', 'Enter the 6-digit code')} readOnly={action.busy} />
        <div className="mailRetry">
          <span>{t('有效期还剩 ' + (receipt.expires_in_s - elapsed) + ' 秒', (receipt.expires_in_s - elapsed) + 's left')}</span>
          <Button type="button" className={link} disabled={action.busy || !!retry}
            onClick={() => bind ? askAgain(true) : send(receipt.email)}>
            {retry ? t(retry + ' 秒后重发', 'Resend in ' + retry + 's') : t('重发验证码', 'Resend code')}
          </Button>
        </div>
      </div>}
    {problem && <p role="alert">{problem}{(loginFailed || expiredFlow) && registration?.hint}</p>}
    <div className={personal ? 'prefActions' : undefined}>
      {personal && <Button type="button" onClick={() => abandon(true)}>{back}</Button>}
      {expiredFlow ? <Button type="button" className={personal ? 'primary' : 'primary loginAction'} onClick={restart}>
        {t('重新开始', 'Start again')}
      </Button> : <Button type="submit" className={personal ? 'primary' : 'primary loginAction'} aria-describedby={reason}
        disabled={action.busy || !enabled || closed}>
        {action.busy ? t('请稍候…', 'Please wait…') : label}
        {!personal && !action.busy && <RiArrowRightLine aria-hidden />}
      </Button>}
    </div>
    {!personal && receipt && <div className="authorSwitch">
      <Button type="button" className="authorLink" onClick={() => abandon(true)}>{back}</Button>
      {loginFailed && registration && <Button type="button" className="authorLink" onClick={() => {
        abandon(false)
        registration.start()
      }}>{t('注册账号', 'Create an account')}</Button>}
    </div>}
  </form>
}
