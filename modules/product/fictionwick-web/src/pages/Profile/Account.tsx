import { useLanguage } from '../../i18n'
import { Button, Chip, Dialog } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { lazy, Suspense, startTransition, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { RiCoinsLine, RiToolsLine, RiLogoutBoxRLine, RiSettings3Line, RiUser3Line } from '@remixicon/react'
import { RailMenu } from '../../components/Shell/RailMenu'
import { useTools } from '../../router/useTools'
import { useAccess } from '../../stores/AccessProvider'
import { hasRole, release, scoped } from '../../stores/access'
import type { Book } from '../../types/workspace'
import { AuthorAuth } from '../Access/AuthorAuth'
import { HomeAuth } from '../Home/HomeAuth'
import { leaveAuthor, signedAuthor } from '../Access/authorSession'
import { Avatar, Profile, profileName, readProfile } from './Profile'
import { restoreDisplayScale } from './DisplaySettings'
import './profile.css'
import type { SettingsSection } from './Settings'
const Settings = lazy(() => import('./Settings'))

function Surface({ children, label, close, compact }: {
  compact?: boolean; children: ReactNode; label: string; close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return createPortal(<Dialog ref={ref} className={compact ? 'writerSurface authorWindow' : 'writerSurface'} aria-label={label}
    onCancel={event => { event.preventDefault()
      if (!event.currentTarget.querySelector('[aria-busy="true"]')) close() }}>{children}</Dialog>, document.getElementById('root')!)
}

export function AuthorWindow({ close, enter, shelf, english: languageOverride }: {
  close: () => void; enter: () => void; shelf?: boolean; english?: boolean
}) {
  const language = useLanguage()
  const english = languageOverride ?? language.english
  return <Surface compact label={english ? 'Sign in' : '登录'} close={close}>
    <AuthorAuth shelf={shelf} english={english} onEnter={() => { restoreDisplayScale(); enter() }} onBack={close} />
  </Surface>
}

// Hash navigation keeps the editor, its unsaved selection and the home composer mounted.
export function Account({ books, homeAuth, dismissMenu, guestLogin, english: languageOverride }: {
  homeAuth?: { home: RefObject<HTMLDivElement | null>; enter: () => void; entering: boolean }
  books?: Book[]; dismissMenu: () => void; guestLogin?: () => void; english?: boolean
}) {
  const language = useLanguage()
  const english = languageOverride ?? language.english
  const { t } = language
  const home = !books
  const session = useAccess()
  const tools = useTools()
  const location = useLocation()
  const navigate = useNavigate()
  const [account, setAccount] = useState(signedAuthor)
  const [profile, setProfile] = useState(readProfile)
  const dismissHomeLogin = useRef<() => void>(null)
  if (scoped && !hasRole('author')) return null
  const signed = scoped || !!account
  const name = profileName(profile, english)
  const accountLabel = signed ? (english ? 'My profile' : '个人主页') : (english ? 'Sign in' : '登录')
  const visible = location.hash === '#profile' || (!scoped && ['#login', '#shelf-login'].includes(location.hash))
  const login = !signed
  const homeLogin = !!homeAuth && login && location.hash === '#login'
  function page(hash: string, replace = false) {
    navigate({ pathname: location.pathname, search: location.search, hash }, { replace, state: location.state })
  }
  function enter() {
    // Replace the route and account together. An intermediate #login or
    // #profile dialog can steal focus from the newly visible composer.
    startTransition(() => {
      setAccount(signedAuthor())
      setProfile(readProfile())
      if (location.hash === '#shelf-login') navigate('/studio.html?view=shelf', { replace: true })
      else page('', true)
    })
  }
  function exit() {
    if (session) {
      page('', true)
      session.exit()
    } else {
      leaveAuthor()
      startTransition(() => {
        setAccount('')
        navigate('/', { replace: true })
      })
    }
  }
  const close = () => page('', true)
  // Keep the current screen (including #skills or #profile) underneath the dialog.
  const direct = location.hash === '#display' || location.hash === '#settings'
  const settings = signed ? direct ? 'general' : location.state?.settings : undefined
  function showSettings(section?: SettingsSection) {
    dismissMenu()
    if (!section && direct) return close()
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, {
      replace: !!settings, state: { ...location.state, settings: section },
    })
  }
  return <>
    <div className={home ? 'writerHome' : 'writerRail'}>
      <Button type="button" className="writerEntry" aria-label={accountLabel}
        aria-expanded={home && login ? homeLogin : undefined}
        aria-haspopup="dialog" title={accountLabel} onClick={() => {
          dismissMenu()
          if (login && guestLogin) return guestLogin()
          if (homeLogin) return dismissHomeLogin.current?.()
          page(signed ? '#profile' : '#login')
        }}>
        {signed ? <Avatar variant={profile.avatar} /> : <span className="writerGuest"><RiUser3Line /></span>}
        {(!home || !signed) && <span className="writerLabel">
          <span className="cut" title={signed ? name : undefined}>{signed ? name : accountLabel}</span>
          {!home && <small>{signed ? t('个人空间', 'My space') : t('留下你的故事', 'Keep your stories')}
            {signed && !scoped && <Chip variant="caption" color="soft" className="writerTrialFlag">{t('体验', 'Demo')}</Chip>}
          </small>}
        </span>}
      </Button>
      {!home && !(guestLogin && login) && <RailMenu className="accountMore" label={t('账号菜单', 'Account menu')} trigger={<Chevron />}>
        {close => <>
          <Button onClick={() => { close(); dismissMenu(); page(signed ? '#profile' : '#login') }}>
            <RiUser3Line />{accountLabel}
          </Button>
          {signed && <>
            <Button className="settingsEntry" aria-haspopup="dialog" onClick={() => { close(); showSettings('general') }}>
              <RiSettings3Line />{t('设置', 'Settings')}
            </Button>
            {!scoped && <Button className="usageEntry" aria-haspopup="dialog" onClick={() => { close(); showSettings('usage') }}>
              <RiCoinsLine />{t('用量与费用', 'Usage & costs')}
            </Button>}
          </>}
          {!scoped && <Button onClick={() => { close(); dismissMenu(); tools.visit('models') }}>
            <RiToolsLine />{t('模型配置', 'Model settings')}
          </Button>}
          {(!signed || scoped) && <Button onClick={() => { close(); dismissMenu(); tools.visit('cost') }}>
            <RiCoinsLine />{scoped ? t('我的费用', 'My costs') : t('设置与用量', 'Settings & usage')}
          </Button>}
          {signed && <>
            <div className="railRule" />
            {release && <small className="signOutNotice">{t('退出不会暂停已授权的委托。', 'Signing out won’t pause authorized commissions.')}</small>}
            <Button onClick={() => { close(); dismissMenu(); exit() }}>
              <RiLogoutBoxRLine />{session ? t('切换身份', 'Switch account') : t('退出登录', 'Sign out')}
            </Button>
          </>}
        </>}
      </RailMenu>}
    </div>
    {settings && <Suspense fallback={null}>
      <Settings initial={settings} close={() => showSettings()} exit={exit} />
    </Suspense>}
    {visible && (login ? homeLogin
      ? <HomeAuth ref={dismissHomeLogin} {...homeAuth} english={english} close={close} />
      : <AuthorWindow shelf={location.hash === '#shelf-login'} english={english} enter={enter} close={close} /> :
      <Surface label={accountLabel} close={close}>
        <Profile onSettings={() => showSettings('general')} books={books} profile={profile} update={setProfile} onClose={close} onExit={exit} />
      </Surface>)}
  </>
}
