import { useState } from 'react'
import { Button } from '../../boardui'
import { useLanguage } from '../../i18n'
import { finishGoogle, startGoogle } from '../../services/publicAuth'
import { goToGoogle } from '../../stores/publicAuth'
import { useAccess } from '../../stores/AccessProvider'
import { MailForm, type MailStage } from '../Access/MailForm'
import { authMessage, useAuthAction, useAuthOptions, useGoogleReturn } from '../Access/usePublicAuth'

export function PublicIdentity() {
  const { t } = useLanguage()
  const { options, failed, reload } = useAuthOptions(true)
  const access = useAccess()
  const [linking, link] = useState<'email' | 'google' | 'setup'>()
  const [stage, show] = useState<MailStage>('request')
  const action = useAuthAction()
  const methods = options?.methods
  const canLinkGoogle = options?.google && methods?.email_masked && !methods.google
  function refresh() {
    link(undefined)
    show('request')
    reload()
  }

  function finish(confirm = false) {
    if (!canLinkGoogle) return action.warn('GOOGLE_DISABLED')
    void action.run(async signal => {
      const reply = await finishGoogle('bind', signal, confirm)
      if (signal.aborted) return
      if (reply.result === 'confirm_bind') link('google')
      else refresh()
    })
  }

  const returning = useGoogleReturn(true, !!options, intent => {
    if (intent === 'bind') finish()
    else action.warn('EXPIRED')
  })
  function begin() {
    if (!canLinkGoogle) return
    void action.run(async signal => {
      const url = await startGoogle('bind', signal)
      await goToGoogle(url, 'bind', signal)
    })
  }

  return <section className="prefGroup prefIdentity" aria-busy={action.busy}>
    <h3>{linking === 'setup' ? t('设置登录密码', 'Set a password') : t('登录方式', 'Sign-in methods')}</h3>
    {failed ? <>
      <p role="alert">{authMessage(failed, t)}</p>
      <Button className="prefLink" onClick={reload}>{t('重试', 'Try again')}</Button>
    </> : !options || returning ? <p role="status">{t('正在核实…', 'Checking…')}</p> :
      !methods ? <div className="prefRow">{t('受邀账号密码', 'Invited account password')}</div> :
      linking === 'setup' ? <>
        {stage === 'request' && <p>
          {t('请用已绑定的邮箱验证身份。', 'Verify your linked email to set a password.')} {methods.email_masked}
        </p>}
        <MailForm purpose="setup" onStage={show} cancel={refresh} restart={refresh} complete={() => access?.passwordChange(true)}
          disconnected={() => access?.passwordChange(false)} />
      </> : linking === 'email' ? <>
        <p>{stage === 'verify' ? t('验证后即可用此邮箱登录当前书架。', 'After verification, this email opens your current bookshelf.') :
          t('输入原账号密码和空闲邮箱。收码后，确认将邮箱绑定到当前书架。', 'Enter your current password and an unused email. Confirm the link after you receive a code.')}</p>
        <MailForm purpose="bind" onStage={show} cancel={refresh} restart={refresh} complete={refresh} disconnected={refresh} />
      </> : <>
        {methods.invited && methods.password && <div className="prefRow">
          <strong>{t('受邀账号密码', 'Invited account password')}</strong>
          <small>{options.password ? t('可登录', 'Enabled') : t('暂不可用', 'Unavailable')}</small>
        </div>}
        {(options.email || methods.email_masked) && <div className="prefRow">
          <div>
            <strong>{t('邮箱', 'Email')}</strong>
            <small>{methods.email_masked || t('尚未绑定', 'Not linked')}</small>
          </div>
          {!methods.email_masked && methods.invited && methods.password && options.email &&
            <Button className="prefLink" disabled={action.busy} onClick={() => { action.warn(''); link('email') }}>
              {t('绑定邮箱', 'Link email')}
            </Button>}
        </div>}
        {methods.email_masked && <div className="prefRow">
          <div>
            <strong>{t('邮箱密码', 'Email password')}</strong>
            <small>{methods.password ? options.email_password ? t('可登录', 'Enabled') : t('暂不可用', 'Unavailable')
              : t('尚未设置密码', 'No password yet')}</small>
            {methods.password && <small>{t('需要重设时，退出后选择「忘记密码」。', 'To reset, sign out and select “Forgot password?”.')}</small>}
            {!methods.password && !options.email_password && <small>{t('暂时无法设置密码。', 'Password setup is unavailable.')}</small>}
            {!options.email && <small>{t('暂时无法发送验证码。', 'Email codes are unavailable.')}</small>}
          </div>
          {!methods.password && options.email && options.email_password &&
            <Button className="prefLink" disabled={action.busy} onClick={() => { action.warn(''); link('setup') }}>
              {t('设置密码', 'Set a password')}
            </Button>}
        </div>}
        {options.google && <div className="prefRow">
          <div>
            <strong>Google</strong>
            <small>{methods.google ? t('已绑定', 'Linked') : !methods.email_masked ?
              t('请先绑定邮箱。', 'Link an email first.') :
              t('请先用原密码或邮箱重新登录，再选择相同邮箱的 Google 账号。', 'Sign in again with your password or email, then choose the Google account with the same email.')}</small>
          </div>
          {canLinkGoogle && !linking && <Button className="prefLink" disabled={action.busy} onClick={begin}>
            {t('绑定 Google', 'Link Google')}
          </Button>}
        </div>}
        {linking === 'google' && <>
          <p>{t('确认把刚才验证的 Google 身份绑定到当前账号 ', 'Link the Google identity you just verified to this account ')}{methods.email_masked}{t('？', '?')}</p>
          <div className="prefActions">
            <Button disabled={action.busy} onClick={() => link(undefined)}>{t('取消', 'Cancel')}</Button>
            <Button className="primary" disabled={action.busy} onClick={() => finish(true)}>{t('确认绑定', 'Confirm link')}</Button>
          </div>
        </>}
        {action.busy && <p role="status">{t('正在验证…', 'Verifying…')}</p>}
        {action.problem && <p role="alert">{authMessage(action.problem, t)}</p>}
      </>}
  </section>
}
