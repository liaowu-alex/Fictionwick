import { archiveSync } from '../../stores/archives'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { RiArrowRightUpLine, RiDownloadLine } from '@remixicon/react'
import { Button, Input, Select } from '../../boardui'
import { useLanguage } from '../../i18n'
import { readWorkspace } from '../../services/workspaces'
import { PublicIdentity } from './PublicIdentity'
import { activeAccess, release, scoped } from '../../stores/access'
import { studioPath } from '../../stores/entrance'
import { lengthOf } from '../../utils/text'
import type { Book, Project } from '../../types/workspace'
import { changeDemoPassword, signedAuthor } from '../Access/authorSession'
import { usePreferences, defaults } from './preferences'
import { setDisplayScale } from './DisplaySettings'
import { useReadingSize } from '../../components/Outcomes/ReadingSize'
import { resetColumns } from '../../components/Shell/ColumnDividers'

export function AccountSettings({ exit }: { exit: () => void }) {
  const { t } = useLanguage()
  const [action, set] = useState<'exit'|'password'>()
  const [busy, wait] = useState(false)
  const [notice, say] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const current = String(form.get('current'))
    const next = String(form.get('new'))
    if (!next.trim() || next.length < 8 || next.length > 64) return say(t('请使用 8 到 64 个字符。','Use 8–64 characters.'))
    if (next !== form.get('again')) return say(t('两次新密码不一致。','New passwords do not match.'))
    if (next === current) return say(t('新密码和当前密码相同。','Please choose a different password.'))
    wait(true)
    try {
      if (!await changeDemoPassword(current, next)) return say(t('请检查当前密码。','Check your current password.'))
      set(undefined)
      say(t('本机体验密码已更新。','Local demo password updated.'))
    } catch { say(t('修改失败，请检查浏览器存储。','Could not save. Check browser storage.')) }
    finally { wait(false) }
  }
  const signOut = scoped ? t('切换身份','Switch account') : t('退出登录','Sign out')
  function cancel() { set(undefined); say('') }
  return <>
    {release ? <PublicIdentity /> : <section className="prefGroup">
      <h3>{t('当前账号','Current account')}</h3>
      <div className="prefRow">
        <div><strong>{scoped ? t('作者工作区','Author workspace') : signedAuthor()}</strong>
          <small>{scoped ? t('身份和访问权限由工作区管理。','Access is managed by the workspace.') :
            t('本机体验账号，仅在当前浏览器中使用。请勿使用真实密码。','Local demo in this browser. Do not use a real password.')}</small>
        </div>
        {!scoped && !action && <Button className="prefLink" onClick={() => { set('password'); say('') }}>{t('修改密码','Change password')}</Button>}
      </div>
      {!scoped && action === 'password' && <form aria-busy={busy} onSubmit={submit}>
        {([['current', t('当前密码','Current password')], ['new', t('新密码','New password')], ['again',t('确认新密码','Confirm password')]] as const).map(([name,label]) =>
          <label key={name} className="prefRow">{label}<Input type="password" name={name} autoComplete={name === 'current' ? 'current-password' : 'new-password'}
            required maxLength={64} disabled={busy} placeholder={name === 'new' ? t('8 到 64 个字符','8–64 characters') : undefined} /></label>)}
        <div className="prefActions"><Button type="button" disabled={busy} onClick={cancel}>{t('取消','Cancel')}</Button>
          <Button type="submit" className="primary" disabled={busy}>{busy ? t('保存中…','Saving…') : t('确认修改','Update password')}</Button></div>
      </form>}
      {notice && <p role="status">{notice}</p>}
    </section>}
    <section className="prefGroup">
      <h3>{t('登录状态','Session')}</h3>
      {release && <p>{t('退出不会暂停已授权的委托。如需暂停，请先到工作台处理。', 'Signing out won’t pause authorized commissions. Pause them in the studio first if needed.')}</p>}
      {action !== 'exit' ? <Button className="prefLink" disabled={busy} onClick={() => { set('exit'); say('') }}>{signOut}</Button> :
        <><p>{t('请先保存尚未提交的修改，确认离开当前账号吗？','Save any unsent edits first. Leave this account?')}</p>
          <div className="prefActions"><Button onClick={cancel}>{t('取消','Cancel')}</Button><Button className="primary" onClick={exit}>{signOut}</Button></div></>}
    </section>
  </>
}

function downloadText(project: Project) {
  const body = [project.title, ...project.revision.chapters.map(chapter => chapter.title + '\n\n' + chapter.body)].join('\n\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([body], {type:'text/plain;charset=utf-8'}))
  a.download = project.title.replace(/[/\\:*?"<>|]/g, '_') + '.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function StoryData({ id }: { id: string }) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [story, show] = useState<Project>()
  const [error, failed] = useState(false)
  const [author] = useState(() => scoped ? activeAccess() : signedAuthor())
  useEffect(() => {
    const ctrl = new AbortController()
    readWorkspace(id, undefined, ctrl.signal).then(data => {
      if (!ctrl.signal.aborted) show(data.project ?? undefined)
    }).catch(() => { if (!ctrl.signal.aborted) failed(true) })
    return () => ctrl.abort()
  }, [id])
  if (error || author !== (scoped ? activeAccess() : signedAuthor())) return <p role="alert">{t('读取失败，请重新选择作品。','Unable to read. Select the story again.')}</p>
  if (!story) return <p role="status">{t('正在读取…','Loading…')}</p>
  const attachments = story.messages.reduce((n, msg) => n + (msg.attachments?.length ?? 0), 0)
  const permits = story.permits.filter(p => p.active).length
  const count = lengthOf(story.revision.chapters)
  return <>
    <div className="prefRow">
      <div><strong>{t('已保存正文','Saved manuscript')}</strong><small>{count ? count.toLocaleString() + t(' 字，不含候选稿和批注。',' characters. Excludes proposals and comments.') : t('暂无已保存的正文。','No saved manuscript yet.')}</small></div>
      <Button className="prefLink" disabled={!count} onClick={() => downloadText(story)}><RiDownloadLine />{t('导出 TXT','Export TXT')}</Button>
    </div>
    <div className="prefRow">
      <div><strong>{t('资料与授权','Sources & permissions')}</strong><small>{story.sources.length}{t(' 份资料 · ',' sources · ')}{permits}{t(' 项有效授权 · ',' active grants · ')}{attachments}{t(' 个对话附件',' chat files')}</small></div>
      <Button className="prefLink" onClick={() => navigate(studioPath + '?view=sources&project_id=' + encodeURIComponent(id))}>{t('管理资料','Manage')}<RiArrowRightUpLine /></Button>
    </div>
  </>
}

export function DataSettings() {
  const { t } = useLanguage()
  const { update } = usePreferences()
  const { setSize } = useReadingSize()
  const [books, setBooks] = useState<Book[]>()
  const [failed, fail] = useState(false)
  const [selected, choose] = useState('')
  const [reset, ask] = useState<'confirm'|'done'>()
  useEffect(() => {
    const ctrl = new AbortController()
    readWorkspace(undefined, undefined, ctrl.signal).then(data => {
      if (!ctrl.signal.aborted) setBooks(data.books)
    }).catch(() => { if (!ctrl.signal.aborted) fail(true) })
    return () => ctrl.abort()
  }, [])
  function restore() {
    if (!update({ measure:defaults.measure, lineHeight:defaults.lineHeight, rememberLayout:true, motion:defaults.motion, sound:defaults.sound })) return
    if (!resetColumns() || !setDisplayScale('normal')) return window.dispatchEvent(new Event('fictionwick:preference-error'))
    setSize('auto')
    ask('done')
  }
  return <>
    <section className="prefGroup">
      <h3>{t('作品数据','Story data')}</h3>
      <p>{t('选择作品，导出已保存的正文或检查资料授权。导出的文件不包含对话、附件和参考原文。','Choose a story to export its saved text or review access. Chat, files and source texts stay out of the download.')}</p>
      {failed ? <p role="alert">{t('未能读取作品，请稍后重试。','Unable to load stories. Try again later.')}</p> :
        books?.length === 0 ? <p>{t('暂无作品','No stories yet')}</p> :
          <label className="prefRow">{t('选择作品','Story')}<Select value={selected} disabled={!books} onChange={e => choose(e.target.value)}>
            <option value="">{books ? t('请选择','Choose a story') : t('正在读取…','Loading…')}</option>
            {books?.map(book => <option key={book.id} value={book.id}>{book.title}</option>)}
          </Select></label>}
      {selected && <StoryData key={selected} id={selected} />}
    </section>
    <section className="prefGroup">
      <h3>{archiveSync ? t('账号存档', 'Account archives') : t('本机数据','Local data')}</h3>
      <p>{archiveSync ? t('登录同一账号可继续查看已保存的资料和偏好。未同步的修改只保留在本机。', 'Sign in on another device to access saved preferences and profile details. Unsynced changes stay here.') : scoped ? t('显示偏好保留在这台设备上。个人创作指令仅在当前身份会话内使用。','Display preferences stay on this device. Personal instructions are scoped to your session.') :
        t('本机体验共用同一作品库。切换体验账号不会隔离作品，请勿在公共设备上使用私稿。','Local demo accounts share one library. Avoid using private manuscripts on shared devices.')}</p>
      <div className="prefRow">
        <div><strong>{t('重置显示偏好','Reset display preferences')}</strong><small>{t('恢复字号、行距、宽度、布局、动效与交互音效。作品和创作偏好保留。','Restore type, spacing, widths, layout, motion and sound. Stories and writing preferences stay intact.')}</small></div>
        {reset !== 'confirm' && <Button className="prefLink" onClick={() => ask('confirm')}>{reset === 'done' ? t('已重置','Reset complete') : t('重置','Reset')}</Button>}
      </div>
      {reset === 'confirm' && <div className="prefActions"><Button onClick={() => ask(undefined)}>{t('取消','Cancel')}</Button>
        <Button className="primary" onClick={restore}>{t('确认重置','Confirm reset')}</Button></div>}
    </section>
  </>
}
