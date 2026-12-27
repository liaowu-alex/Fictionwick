import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { RiArrowRightLine, RiCloseLine } from '@remixicon/react'
import { Button, Input } from '../../boardui'
import swallow from '../../assets/swallow.png'
import { useLanguage } from '../../i18n'
import { finishGoogle, startGoogle } from '../../services/publicAuth'
import { goToGoogle } from '../../stores/publicAuth'
import type { LoginKind } from '../../types/publicAuth'
import type { Session } from '../../stores/access'
import { authMessage, useAuthAction, useAuthOptions, useGoogleReturn } from './usePublicAuth'
import { MailForm, Password, type MailStage } from './MailForm'
import './authorAuth.css'

export interface Invitation {
  message: string
  checking?: boolean
  generation?: number
  enter: (account: string, proof: string, draft?: string, verified?: Session, signal?: AbortSignal, loginKind?: LoginKind) => Promise<void>
}

type Stage = 'login' | 'register' | LoginKind | 'reset' | 'google_email'

export function dismissOnBackdrop(event: MouseEvent<HTMLDialogElement>, dismiss: () => void) {
  if (event.target === event.currentTarget && !event.currentTarget.querySelector('[data-keep-open]')) dismiss()
}

export function InvitationForm({ enter, message, close, checking, draft, modal }: Invitation & {
  close: () => void; draft?: string; modal?: boolean
}) {
  const { t, english } = useLanguage()
  const home = !modal && draft !== undefined
  const [step, setStep] = useState<Stage>()
  const [openVersion, setOpenVersion] = useState<string>()
  const [acceptedVersion, setAcceptedVersion] = useState<string>()
  const noticeButton = useRef<HTMLButtonElement>(null)
  const [reset, done] = useState(false)
  const [phase, setPhase] = useState<MailStage>('request')
  const verification = phase !== 'request'
  const [supplement, resume] = useState<'register' | 'login'>()
  const { options, reload, failed } = useAuthOptions(false, !checking)
  const action = useAuthAction()
  const stage = step ?? (options?.email ? 'login' : options?.email_password ? 'email' : options?.password ? 'invited' : 'login')
  const register = stage === 'register'
  const password = stage === 'email' || stage === 'invited'
  const version = options?.privacy_version
  const expanded = !!version && openVersion === version
  const approved = !!version && acceptedVersion === version
  const methods = !!(options?.email || options?.email_password || options?.password || options?.google)
  const root = useRef<HTMLDivElement>(null)

  function switchTo(next?: Stage) {
    action.warn('')
    setPhase('request')
    setStep(next)
    setOpenVersion(undefined)
    setAcceptedVersion(undefined)
    done(false)
    resume(undefined)
  }

  function finish(intent: 'register' | 'login') {
    if (!options?.google) return action.warn('GOOGLE_DISABLED')
    void action.run(async signal => {
      const result = await finishGoogle(intent, signal)
      if (signal.aborted) return
      if (result.session) await enter('', '', draft, result.session, signal)
      else if (options.email && !supplement) {
        setStep('google_email')
        resume(intent)
      } else action.warn('MAIL_UNAVAILABLE')
    })
  }
  const returning = useGoogleReturn(false, !!options, intent => {
    if (intent === 'expired' || intent === 'bind') action.warn('EXPIRED')
    else finish(intent)
  })

  useLayoutEffect(() => {
    const container = root.current!
    container.closest('.homeAuthScroll, .authorWindow')?.scrollTo(0, 0)
    // Even a momentary focus on the address can open the browser's saved accounts menu.
    container.querySelector<HTMLElement>('#loginTitle')?.focus({ preventScroll: true })
  }, [stage, phase, returning, methods])

  function google() {
    if (!options?.google || (register && !approved)) return
    const intent = register ? 'register' : 'login'
    void action.run(async signal => {
      const url = await startGoogle(intent, signal, options.privacy_version)
      await goToGoogle(url, intent, signal, draft)
    })
  }

  const title = {
    login: options?.email ? t('邮箱验证码登录', 'Sign in with an email code') : t('登录', 'Sign in'),
    register: t('创建账号', 'Create an account'), invited: t('受邀账号登录', 'Invited account'),
    email: t('邮箱密码登录', 'Email and password'),
    reset: t('找回密码', 'Reset your password'), google_email: t('验证邮箱', 'Verify your email'),
  }[stage]
  const intro = {
    login: home ? t('登录 Fictionwick，回到你的写作空间。', 'Sign in to your Fictionwick workspace.') :
      t('登录后继续写作，内容不会自动发送。', 'Sign in to keep writing. Nothing will be sent.'),
    register: t('先验证邮箱，再设置登录密码。', 'Verify your email, then set a password.'),
    email: t('使用已验证的邮箱和密码登录。', 'Use your verified email and password.'),
    invited: t('使用受邀账号，回到你的写作空间。', 'Use your invited account to continue writing.'),
    reset: t('请使用原账号绑定的邮箱。还没有密码？请收码登录后前往「账号与安全」设置。',
      'Use your linked email. No password yet? Sign in with a code and open Account & security to set one.'),
    google_email: t('请验证刚才在 Google 选择的邮箱。', 'Verify the email you chose on Google.'),
  }[stage]
  const busy = action.busy || checking
  const mailSignup = options?.register && options.email && options.email_password
  const signup = mailSignup || options?.register && options.google
  const registrationHint = signup ? t('首次使用？请选择「注册账号」。', ' New here? Choose “Create an account”.') : ''
  const issue = password && action.problem === 'UNAUTHORIZED'
    ? t('登录失败，请核对账号和密码。', 'Sign-in failed. Check your account and password.') + registrationHint
    : authMessage(action.problem, t) || message
  const heading = phase === 'password' ? (register ? t('设置登录密码', 'Set a password') : t('重设密码', 'Reset password')) :
    phase === 'verify' && register ? t('验证注册邮箱', 'Verify your registration email') :
      phase === 'verify' && stage === 'login' ? t('验证并登录', 'Verify and sign in') : title
  const privacyNotice = register && options && !verification && <div className="mailPrivacy">
    {!approved && <p id="privacy-requirement">{mailSignup
      ? t('请先阅读并同意隐私说明，才能获取验证码。', 'Read and agree to the privacy notice to request a code.')
      : t('请先阅读并同意隐私说明，才能注册。', 'Read and agree to the privacy notice to sign up.')}</p>}
    <Button ref={noticeButton} type="button" className="authorLink" aria-expanded={expanded}
      aria-controls="registration-privacy" onClick={() => setOpenVersion(expanded ? undefined : version)}>
      {expanded ? t('收起隐私说明', 'Hide privacy notice') : t('查看隐私说明', 'Read privacy notice')}
    </Button>
    <div id="registration-privacy" hidden={!expanded}>
      <p>{t('版本 ', 'Version ')}{version}</p>
      <p>{t('本站用邮箱识别账号。邮件服务会处理邮箱、验证码邮件和投递状态。', 'We use your email to identify your account. The mail service processes your address, code email and delivery status.')}</p>
      {options.google && <p>{t('选用 Google 时，仅请求身份、邮箱和基本资料。', 'Google sign-in requests only your identity, email and basic profile.')}</p>}
      <p>{t('验证时不会把作品交给身份服务，也不会自动建书或发送文字。', 'Verification does not share your writing, create a story or send your text.')}</p>
    </div>
    {approved ? <span role="status">{t('已同意', 'Accepted')}</span> :
      <Button type="button" className="authorLink" disabled={!expanded} onClick={() => {
        setAcceptedVersion(version)
        setOpenVersion(undefined)
        noticeButton.current?.focus()
      }}>{t('我已阅读并同意', 'I’ve read and agree')}</Button>}
  </div>

  return <div className="loginScene authorCompact publicSignIn" lang={english ? 'en' : 'zh-CN'}>
    <Button type="button" className="authorClose" disabled={!!busy} onClick={close} aria-label={t('关闭登录', 'Close sign-in dialog')}>
      <RiCloseLine aria-hidden />
    </Button>
    <div className="loginBody"><div ref={root} className="authorAuth" data-stage={stage} aria-busy={action.busy}
      data-keep-open={verification || register || stage === 'reset' || undefined}
      data-preparing={(!options || returning) && !failed || undefined}>
      {!home && <img className="authorBird" src={swallow} alt="" />}
      <h1 id="loginTitle" tabIndex={-1}>{heading}</h1>
      {failed || options && !methods ? <>
        <p role="alert">{failed ? authMessage(failed, t) :
          t('暂时无法使用登录服务，请稍后重试。', 'Sign-in is temporarily unavailable.')}</p>
        <Button className="authorLink" onClick={reload}>{t('重试', 'Try again')}</Button>
      </> : !options || returning ?
        <p className="loginIntro" role="status">{t('正在验证登录状态…', 'Checking your session…')}</p> : <div inert={action.busy}>
        {!verification && <p className="loginIntro">{intro}</p>}
        {!verification && (stage === 'login' || password) && signup && <div className="authorSwitch accountChoice">
          {t('第一次来？', 'New here?')}
          <Button type="button" disabled={busy} className="authorLink" onClick={() => switchTo('register')}>
            {t('注册账号', 'Create an account')}
          </Button>
        </div>}
        {reset && <p className="mailNote" role="status">{t('密码已重设，请用新密码登录。', 'Password reset. Sign in with your new password.')}</p>}
        {!mailSignup && privacyNotice}
        {issue && <p role="alert">{issue}</p>}
        {password ? <form key={stage} onSubmit={event => {
          event.preventDefault()
          if (busy || !(stage === 'email' ? options.email_password : options.password)) return
          const form = event.currentTarget
          const fields = new FormData(form)
          form.reset()
          void action.run(async signal => enter(String(fields.get('account')).trim(), String(fields.get('proof')), draft, undefined, signal,
            options.legacy ? undefined : stage))
        }}>
          <div className="authorEmailTop">
            <label htmlFor="author-email">{stage === 'email' ? t('邮箱', 'Email') : t('受邀用户名', 'Invited username')}</label>
          </div>
          <Input id="author-email" name="account" autoComplete={stage === 'email' ? 'email' : 'username'}
            inputMode={stage === 'email' ? 'email' : 'text'} autoCapitalize="none" spellCheck={false}
            placeholder={stage === 'email' ? t('输入邮箱地址', 'Enter your email') : t('输入受邀账号', 'Enter your invited account')}
            required pattern=".*\S.*" readOnly={busy} />
          <div className="authorFieldTop">
            <label htmlFor="author-proof">{t('密码', 'Password')}</label>
            {options.email && <Button type="button" className="authorLink" disabled={busy} onClick={() => switchTo('reset')}>{t('忘记密码？', 'Forgot password?')}</Button>}
          </div>
          <Password name="proof" label={t('密码','Password')} busy={!!busy} />
          <Button type="submit" className="primary loginAction" disabled={busy}>
            {busy ? t('正在验证…', 'Verifying…') : <>{t('用密码登录', 'Sign in with password')}<RiArrowRightLine aria-hidden /></>}
          </Button>
        </form> : options.email && (!register || mailSignup) && <MailForm key={stage} purpose={stage} onStage={setPhase}
          enabled={!register || approved} version={version} privacyNotice={privacyNotice}
          registration={stage === 'login' && signup ? { hint: registrationHint, start: () => switchTo('register') } : undefined}
          cancel={() => switchTo()} restart={() => { switchTo(); reload() }}
          complete={async (session, signal) => {
            if (session) await enter('', '', draft, session, signal)
            else if (supplement) finish(supplement)
            else { switchTo(options.email_password ? 'email' : undefined); done(true) }
          }} />}
        {!verification && options.google && (stage === 'login' || register || password && !options.email) &&
          <Button type="button" className="authorLink googleChoice" disabled={busy || register && !approved}
            onClick={google}>{action.busy ? t('正在验证…', 'Verifying…') : register ? t('使用 Google 注册', 'Sign up with Google') : t('使用 Google 登录', 'Sign in with Google')}</Button>}
        {!verification && (stage === 'login' || password ? <div className="authorSwitch mailMethods">
          {options.email && password && <Button type="button" disabled={busy} className="authorLink" onClick={() => switchTo('login')}>
            {t('邮箱验证码登录', 'Email code')}
          </Button>}
          {options.email_password && stage !== 'email' && <Button type="button" disabled={busy} className="authorLink" onClick={() => switchTo('email')}>
            {t('邮箱密码登录', 'Email and password')}
          </Button>}
          {options.password && stage !== 'invited' && <Button type="button" disabled={busy} className="authorLink" onClick={() => switchTo('invited')}>
            {t('受邀账号登录', 'Invited account')}
          </Button>}
          {options.email && !password && <Button type="button" disabled={busy} className="authorLink" onClick={() => switchTo('reset')}>
            {t('忘记密码？', 'Forgot password?')}
          </Button>}
        </div> : <div className="authorSwitch">
          <Button type="button" className="authorLink" onClick={() => switchTo()}>{t('返回登录', 'Back to sign in')}</Button>
        </div>)}
      </div>}
    </div></div>
  </div>
}
