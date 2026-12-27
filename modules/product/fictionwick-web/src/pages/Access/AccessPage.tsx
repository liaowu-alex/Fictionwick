import { useLanguage } from '../../i18n'
import { Button, Dialog, Input } from '../../boardui'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { RiArrowLeftLine, RiArrowRightLine, RiEyeLine, RiEyeOffLine } from '@remixicon/react'
import signature from '../../assets/signature.svg'
import { release } from '../../stores/access'
import { dismissOnBackdrop, InvitationForm, type Invitation } from './InvitationForm'
import './access.css'

export function LoginScene({ children, back, backLabel, waiting = false }: {
  children: ReactNode
  back: () => void
  backLabel: string
  waiting?: boolean
}) {
  const { t } = useLanguage()
  return <main className="accessPage loginScene scroll">
    <div className="loginIllustration">
      <div className="loginLandscape" aria-hidden />
      <img className="loginLogo" alt="Fictionwick" src={signature} />
      <p className="loginVerse">{t('她寄来一封很薄的信，', 'She sent a thin little letter,')}<br />{t('里面夹着一整个夏天。', 'with a whole summer tucked inside.')}</p>
    </div>
    <div className="loginPaper">
      <Button type="button" className="loginBack" onClick={back} disabled={waiting}>
        <RiArrowLeftLine aria-hidden="true" />{backLabel}
      </Button>
      <section className="loginBody" aria-labelledby="loginTitle">
        <div className="loginEdition">{release ? t('受邀作者', 'Invited authors') : t('本机演示', 'Local demo')}</div>
        {children}
      </section>
    </div>
  </main>
}

function StudioSignIn({ message, enter }: Invitation) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [visible, show] = useState(true)
  return <>
    <main className="studioSignIn">
      <Button onClick={() => navigate('/')} aria-label={t('返回首页', 'Back to home')}>
        <img src={signature} alt="Fictionwick" />
      </Button>
      <Button className="primary" aria-haspopup="dialog" onClick={() => show(true)}>{t('登录', 'Sign in')}</Button>
    </main>
    {visible && <StudioDialog message={message} enter={enter} dismiss={() => show(false)} />}
  </>
}

export function StudioDialog({ dismiss, ...invitation }: Invitation & { dismiss: () => void; draft?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    node.querySelector<HTMLElement>('#loginTitle')?.focus({ preventScroll: true })
    return () => node.close()
  }, [])
  function close() {
    if (!ref.current?.querySelector('[aria-busy=true]')) dismiss()
  }
  return <Dialog ref={ref} className="writerSurface authorWindow" aria-labelledby="loginTitle"
      onCancel={event => { event.preventDefault(); close() }}
      onClick={event => dismissOnBackdrop(event, close)}>
      <InvitationForm {...invitation} modal close={close} />
    </Dialog>
}

export function AccessPage({ message, enter }: Invitation) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [waiting, wait] = useState(false)
  const [visible, reveal] = useState(false)
  const account = useRef<HTMLInputElement>(null)
  if (release) return <StudioSignIn message={message} enter={enter} />
  return <LoginScene back={() => navigate('/')} backLabel={t('返回首页', 'Back to home')} waiting={waiting}>
    <h1 id="loginTitle">{t('欢迎回来', 'Welcome back')}</h1>
    <p className="loginIntro">{t('使用本次演示的临时账号和验证值登录。', 'Sign in with the temporary account and access code for this demo.')}</p>
    <form autoComplete="off" aria-busy={waiting} onSubmit={async event => {
      event.preventDefault()
      if (waiting) return
      const form = event.currentTarget
      const fields = new FormData(form)
      form.reset()
      reveal(false)
      wait(true)
      try { await enter(String(fields.get('account')), String(fields.get('proof'))) }
      finally {
        wait(false)
        account.current?.focus()
      }
    }}>
      <label htmlFor="loginAccount">{t('账号', 'Account')}</label>
      <Input id="loginAccount" name="account" ref={account} readOnly={waiting} required
        placeholder={t('输入临时账号', 'Enter your temporary account')} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      <label htmlFor="loginProof">{t('验证值', 'Access code')}</label>
      <div className="loginSecret">
        <Input id="loginProof" type={visible ? 'text' : 'password'} name="proof" readOnly={waiting} required
          placeholder={t('输入验证值', 'Enter your access code')} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        <Button type="button" disabled={waiting} aria-controls="loginProof"
          aria-label={visible ? t('隐藏验证值', 'Hide access code') : t('显示验证值', 'Show access code')} onClick={() => reveal(!visible)}>
          {visible ? <RiEyeOffLine aria-hidden="true" /> : <RiEyeLine aria-hidden="true" />}
        </Button>
      </div>
      {message && <p role="alert">{message}</p>}
      <Button className="primary loginAction" disabled={waiting}>
        {waiting ? t('正在验证…', 'Verifying…') : t('登录', 'Sign in')}{!waiting && <RiArrowRightLine aria-hidden="true" />}
      </Button>
    </form>
  </LoginScene>
}
