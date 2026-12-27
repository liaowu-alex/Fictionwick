import { useLanguage } from '../i18n'
import { Button } from '../boardui'
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState, useTransition, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { HomePage, type HomeInvitation } from '../pages/Home/HomePage'
import { abandonEntry, enterStudio, finishEntry, frontPath } from './entrance'
import { AccessPage } from '../pages/Access/AccessPage'
import type { LoginKind } from '../types/publicAuth'
import { closeSession, readSession } from '../services/sessions'
import { clearReturn, resumeBinding } from './publicAuth'
import { authOptions } from '../services/publicAuth'
import { checkService } from '../services/workspaces'
import { checkedAtSignIn } from '../router/workspaceEntry'
import { loadStudio } from '../router/loadWriting'
import { ApiError } from '../services/client'
import { accessChange, activeAccess, bindAccess, clearAccess, forgetEnvelope, release, sessionSlot, draftProblem, unlockDevice, unlockDrafts,
  type Access, type Session } from './access'

interface Unsaved {
  save?: () => Promise<boolean>
  discard: () => Promise<void>
}
const Context = createContext<{
  exit: () => void
  passwordChange: (confirmed: boolean) => void
  register: (pending?: Unsaved) => void
} | null>(null)
export const useAccess = () => useContext(Context)

function mask(hidden: boolean) {
  document.documentElement.toggleAttribute('data-masked', hidden)
}

export function AccessProvider({ children }: { children: (invitation?: HomeInvitation) => ReactNode }) {
  const { t } = useLanguage()
  const [access, setAccess] = useState<Access>()
  const [, refreshDraftStatus] = useState(0)
  const [checking, setChecking] = useState(true)
  const [entering, transfer] = useTransition()
  const [loginGeneration, resetLogin] = useState(0)
  const [homeGeneration, resetHome] = useState(0)
  const [message, setMessage] = useState<'' | 'invalid' | 'limited' | 'unavailable' | 'ended' | 'unconfirmed' | 'saved' | 'unknown'>('')
  const [choosing, choose] = useState(false)
  const [saving, save] = useState(false)
  const pending = useRef<Unsaved | undefined>(undefined)
  const register = useCallback((state?: Unsaved) => { pending.current = state }, [])
  const channel = useRef<BroadcastChannel | null>(null)
  const generation = useRef(0)
  const navigate = useNavigate()
  const location = useLocation()

  async function enter(account?: string, proof?: string, draft?: string, verified?: Session, signal?: AbortSignal, loginKind?: LoginKind) {
    if (signal?.aborted) return
    let opened: Access | undefined
    const attempt = ++generation.current
    const login = account && proof ? { account, proof, ...(loginKind && { login_kind: loginKind }) } : undefined
    setMessage('')
    try {
      if (release && !login && !verified) {
        try {
          if (localStorage.getItem(sessionSlot) === 'closing') { setMessage('unconfirmed'); return }
        } catch { /* A blocked browser store cannot restore a local key. */ }
      }
      const session = verified ?? await readSession(login, signal)
      if (attempt !== generation.current || signal?.aborted) return
      const next = opened = bindAccess(session)
      if (login || verified) channel.current?.postMessage('changed')
      const live = () => !signal?.aborted && generation.current === attempt && activeAccess() === next &&
        session.scope_key === next.scope_key && !next.controller.signal.aborted
      if (release) {
        if (login || verified) clearReturn()
        const options = await authOptions(next.controller.signal, true, async salt => {
          if (live()) await unlockDevice(next, salt, loginKind === 'email' ? undefined : login)
        })
        if (!live()) return
        if (options.methods) {
          if (!login && !verified) await resumeBinding(next)
          if (!live()) return
          // The marker only retires other tabs. It never unlocks a draft.
          try {
            if (login || verified) {
              next.envelope = crypto.randomUUID()
              localStorage.setItem(sessionSlot, next.envelope)
            } else next.envelope = localStorage.getItem(sessionSlot) || undefined
          } catch { next.envelope = undefined }
        } else if (!verified && !loginKind) await unlockDrafts(next, login)
        else throw new ApiError('请重新登录。', 'UNAUTHORIZED')
      } else await unlockDrafts(next, login)
      if (!live()) return
      if (release && (login || verified)) await Promise.all([checkService(), loadStudio()])
      else await checkService()
      if (!live()) return
      if (login || verified) {
        let destination = finishEntry()
        if (release && draft !== undefined) {
          destination = enterStudio(location.hash === '#shelf-login' ? 'shelf' : 'studio', draft)
        } else if (release) {
          const query = new URLSearchParams(location.search)
          const project = query.get('project_id')
          if (project) destination = '/scoped.html?project_id=' + encodeURIComponent(project)
          else if (query.get('view') === 'shelf') destination = '/scoped.html?view=shelf'
        }
        if (release) checkedAtSignIn(next)
        // BrowserRouter navigates in a transition. Commit the new identity
        // alongside the target to avoid a signed-in home and its book read.
        transfer(() => {
          navigate(destination, { replace: true, state: { fromHomeLogin: draft !== undefined } })
          setAccess(next)
        })
      } else setAccess(next)
    } catch (error) {
      if (generation.current !== attempt || signal?.aborted) return
      clearAccess()
      // Keep a rejected password local to this form so it clears when the author switches methods.
      if (release && login && !opened && error instanceof ApiError && error.code === 'UNAUTHORIZED') throw error
      if (login || verified || !(error instanceof ApiError && error.code === 'UNAUTHORIZED')) {
        setMessage(error instanceof ApiError && error.code === 'UNAUTHORIZED' ? (release ? 'ended' : 'invalid')
          : error instanceof ApiError && error.code === 'LIMIT' ? 'limited' : 'unavailable')
      }
    } finally {
      if (signal?.aborted && opened && activeAccess() === opened) clearAccess()
      if (generation.current === attempt) setChecking(false)
    }
  }

  // A pathname change can replace navigate. Keep session cleanup tied to the
  // provider lifetime so the redirect after login preserves the new access.
  const restoreSession = useEffectEvent(() => { void enter() })
  const retireHome = useEffectEvent(() => {
    if (release && access) resetHome(previous => previous + 1)
  })

  useEffect(() => {
    function reset() {
      generation.current++
      abandonEntry()
      if (release) clearReturn()
      pending.current = undefined
      flushSync(() => {
        retireHome()
        setAccess(undefined)
        setChecking(false)
        choose(false)
        save(false)
        setMessage('ended')
      })
      mask(false)
    }
    function revoke() {
      if (activeAccess()) {
        mask(true)
        clearAccess()
      }
    }
    function storage(event: StorageEvent) {
      const session = activeAccess()
      if (session && event.key === sessionSlot && session.envelope !== event.newValue) revoke()
    }
    // A frozen history entry may miss the broadcast completely. Retire its DOM
    // before the snapshot and start guarded restoration on a persisted pageshow.
    function freeze(event: PageTransitionEvent) {
      if (!event.persisted) return
      if (!activeAccess() && release) resetLogin(value => value + 1)
      revoke()
      mask(true)
    }
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return
      mask(false)
      setChecking(true)
      restoreSession()
    }
    const showDraftWarning = () => refreshDraftStatus(version => version + 1)
    window.addEventListener(draftProblem, showDraftWarning)
    window.addEventListener('pagehide', freeze)
    window.addEventListener('pageshow', restore)
    window.addEventListener(accessChange, reset)
    window.addEventListener('storage', storage)
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel(release ? 'fictionwick.release' : 'talewick.scoped')
      channel.current.onmessage = () => {
        if (!release || activeAccess()) return revoke()
        // Retire a still-anonymous form too, without removing the opening.
        generation.current++
        clearReturn()
        resetLogin(value => value + 1)
        setChecking(false)
      }
    }
    restoreSession()
    const invalidate = () => { generation.current++ }
    return () => {
      invalidate()
      window.removeEventListener(draftProblem, showDraftWarning)
      window.removeEventListener('pagehide', freeze)
      window.removeEventListener('pageshow', restore)
      window.removeEventListener(accessChange, reset)
      window.removeEventListener('storage', storage)
      channel.current?.close()
      clearAccess()
    }
  }, [])

  useEffect(() => {
    if (!access) return
    let check = 0
    async function verify(cover = true) {
      const run = ++check
      if (cover) mask(true)
      try {
        const current = await readSession()
        if (!access || access !== activeAccess() || run !== check) return
        if (!current.active || current.scope_key !== access.scope_key || current.role !== access.role) {
          forgetEnvelope(access)
          clearAccess()
        } else if (!document.hidden) mask(false)
      } catch (error) {
        if (!access || access !== activeAccess() || run !== check) return
        if (error instanceof ApiError && error.code === 'UNAUTHORIZED') {
          forgetEnvelope(access)
          clearAccess()
        } else if (cover || release) clearAccess()
      }
    }
    function hide() { check++; mask(true) }
    function resume() { void verify() }
    function visible() { if (document.hidden) hide(); else resume() }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', resume)
    window.addEventListener('popstate', resume, true)
    const interval = setInterval(() => { if (!document.hidden) void verify(false) }, 30000)
    return () => {
      check++
      clearInterval(interval)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('popstate', resume, true)
    }
  }, [access])

  function passwordChange(confirmed: boolean) {
    if (!access || access !== activeAccess()) return
    mask(true)
    forgetEnvelope(access)
    if (confirmed) channel.current?.postMessage('closed')
    clearAccess()
    setMessage(confirmed ? 'saved' : 'unknown')
    navigate('/scoped.html', { replace: true })
  }

  async function exit() {
    if (!access || access !== activeAccess()) return
    mask(true)
    forgetEnvelope(access)
    if (release) {
      try { localStorage.setItem(sessionSlot, 'closing') } catch { /* No persistent session marker. */ }
    }
    channel.current?.postMessage('closed')
    clearAccess()
    setChecking(true)
    try {
      await closeSession(access.scope_key)
      if (release) {
        try {
          if (localStorage.getItem(sessionSlot) === 'closing') localStorage.removeItem(sessionSlot)
        } catch { /* The server has already confirmed sign-out. */ }
      }
      setMessage('')
    } catch { setMessage('unconfirmed') }
    finally {
      navigate('/scoped.html', { replace: true })
      setChecking(false)
    }
  }

  const home = frontPath(location.pathname, location.search)
  if (checking && !(release && home)) return <p role="status" className="loading">{release ? t('正在验证登录状态…', 'Checking your session…')
    : t('正在验证本机会话…', 'Verifying local session…')}</p>
  let invitation: HomeInvitation | undefined
  if (!access) {
    const messages = {
      invalid: t('身份验证失败，请核对临时账号和验证值。', 'Sign-in failed. Check the temporary account and access code.'),
      limited: t('尝试次数过多，请稍后再登录。', 'Too many attempts. Please try again later.'),
      unavailable: release ? t('暂时无法验证登录状态，请稍后重试。', 'Could not verify your session. Try again later.')
        : t('无法核实本机会话，请重新登录。', 'Couldn’t verify the local session. Sign in again.'),
      saved: t('密码已保存，请用新密码重新登录。', 'Password saved. Sign in again with your new password.'),
      unknown: t('无法确认结果，请用新密码或验证码重新登录后核对。', 'We can’t confirm the change. Sign in again with a code or your new password to check.'),
      ended: t('会话已结束，请重新登录。', 'Your session ended. Sign in again.'),
      unconfirmed: t('本机未确认退出，请重新验证身份。', 'Sign-out was not confirmed on this device. Verify your identity again.'),
    }
    if (!home) return <AccessPage key={loginGeneration} message={message && messages[message]} enter={enter} />
    if (!release) return <HomePage />
    invitation = { generation: loginGeneration, message: message && messages[message], enter, checking: checking || entering, entering }
  }
  // A restored session upgrades the public home in place so typing survives
  // current(). Revocation always retires that tree before another author.
  return <Context.Provider value={access ? { register, passwordChange, exit: () => pending.current ? choose(true) : void exit() } : null}>
    <div key={release && home ? 'home-' + homeGeneration : access?.scope_key}
      inert={choosing || entering} data-invited={release && !!access || undefined}>{children(invitation)}</div>
    {access?.draftWarning && <p className="draftWarning" role="alert">
      {t('尚未同步，本机副本暂不可用，请先保存或另存。', 'Not synced. Local drafts are unavailable. Save your work or keep a separate copy.')}
    </p>}
    {choosing && <div className="exitPrompt scroll">
      <section className="stack box" role="dialog" aria-label={t('处理未保存文字', 'Unsaved changes')}>
        <h2>{t('切换身份前，请处理未保存的文字', 'Save your changes before switching accounts')}</h2>
        <p>{t('保存正文后再退出，或返回编辑器另存副本。舍弃将清除本次修改和待发文字。', 'Save the manuscript and sign out, or return to the editor to save a copy. Discarding clears these changes and any unsent text.')}</p>
        {release && <p>{t('退出不会暂停已授权的委托。如需暂停，请先返回工作台处理。', 'Signing out won’t pause authorized commissions. Pause them in the studio first if needed.')}</p>}
        <div className="row">
          {pending.current?.save && <Button className="primary" disabled={saving} onClick={async () => {
            save(true)
            const ok = await pending.current?.save?.()
            save(false)
            if (ok) await exit()
            else choose(false)
          }}>{t('保存正文并退出', 'Save manuscript and sign out')}</Button>}
          <Button className="secondary" disabled={saving} onClick={async () => {
            save(true)
            await pending.current?.discard()
            await exit()
          }}>{t('确认舍弃并退出', 'Discard changes and sign out')}</Button>
          <Button autoFocus disabled={saving} onClick={() => choose(false)}>{t('返回编辑', 'Return to editor')}</Button>
        </div>
      </section>
    </div>}
  </Context.Provider>
}
