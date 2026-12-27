import { GhostTextarea } from '../../components/Conversation/GhostTextarea'
import { usePreferences } from '../Profile/preferences'
import { useLanguage } from '../../i18n'
import { Button, Dialog } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  RiArrowUpLine, RiArrowRightUpLine, RiUser3Line, RiBookmarkLine,
  RiBookmarkFill, RiCheckLine, RiCloseLine, RiFullscreenExitLine, RiFullscreenLine,
  RiLightbulbLine, RiMenuLine, RiRefreshLine, RiQuillPenLine, RiEqualizerLine, RiLoader4Line,
} from '@remixicon/react'
import { hasRole, release, scoped, activeAccess } from '../../stores/access'
import { abandonEntry, enterStudio, studioPath, waitingText, type Destination } from '../../stores/entrance'
import { ideas, readBookmarks } from '../../stores/storyIdeas'
import { notes } from '../../utils/requests'
import { loadStudio } from '../../router/loadWriting'
import { HomeSignature } from './HomeSignature'
import { Coast } from './Coast'
import { ScenePicker, type Mood } from './scenePicker'
import { EnglishNotes, englishIdeas, englishSheets } from './homeCopy'
import { useStoryStart } from './useStoryStart'
import { StudioDialog } from '../Access/AccessPage'
import { HomeAuth } from './HomeAuth'
import { clearReturn, returnOpening } from '../../stores/publicAuth'
import type { Invitation } from '../Access/InvitationForm'
import { Account } from '../Profile/Account'
import { signedAuthor } from '../Access/authorSession'
import { readWorkspace } from '../../services/workspaces'
import type { Book } from '../../types/workspace'
import { currentTrial, startTrial } from '../../stores/opening/trial'
import { Sample } from './Sample'
import { LayoutPanel } from './LayoutPanel'
import './home.css'

const canAdjust = import.meta.env.DEV && !scoped
const sheetTitles = {
  replace: '换一个开头？',
  saved: '灵感收藏', guide: '使用指南',
  about: '关于 Fictionwick', privacy: '隐私说明',
}
type Sheet = keyof typeof sheetTitles
function HomeNotes({ sheet }: { sheet: Sheet }) {
  if (sheet === 'about') return <>
    <p>也许是离开故乡那天的一场雨，也许是某个人随口说的一句话。很多故事，过了很久才想写下来。</p>
    <p>Fictionwick 是一个中文小说写作空间。你可以从记得最清楚的一幕写起，和创作总监一起找出人物、冲突与结局，把它写成一篇小说。</p>
    <p><small>首页题字使用辰宇落雁体。</small></p>
  </>
  if (sheet === 'privacy') return <>
    <p>这是本机预览。开篇和手稿暂存在当前标签页，收藏和偏好可能留在浏览器里。试写使用本地样例，不请求模型。</p>
    <p>登录网页版不会转移试写内容。关页前请复制想保留的文字。共用设备请使用虚构素材。</p>
  </>
  return <>
    <h3>从一个片段开始</h3>
    <p>轻点风景，写一句话，或点「给我灵感」挑一个开头。按回车进入工作台，按 Shift + 回车换行。</p>
    <h3>试着改写开篇</h3>
    <p>直接编辑样稿，或选中一句话，写下想怎么改。要保存作品或使用在线创作功能，请先复制文字，再打开<a href="https://fictionwick.com/" target="_blank" rel="noopener noreferrer">网页版</a>。</p>
  </>
}

export type HomeInvitation = Invitation & { entering: boolean }

export function HomePage({ invitation }: { invitation?: HomeInvitation }) {
  const { hash } = useLocation()
  const dismiss = useRef<() => void>(null)
  const studioLogin = !!invitation && hash === '#studio-login'
  const prompt = !!invitation && (hash === '#login' || hash === '#shelf-login')
  const { english, setEnglish, mood, setMood, t: tr } = useLanguage()
  const singleLine = (text: string) => english ? <span className="cut" title={text}>{text}</span> : text
  const [params, set] = useSearchParams()
  const navigate = useNavigate()
  // Binding a session for the health check does not authorize the public tree.
  const session = invitation ? undefined : activeAccess()
  useEffect(() => {
    // An already valid session can finish restoring while the visitor is
    // looking at the invitation. Drop the obsolete hash to unblock writing.
    if (release && session && (hash === '#login' || hash === '#shelf-login' || hash === '#studio-login')) {
      navigate({ search: params.toString(), hash: '' }, { replace: true })
    }
  }, [hash, navigate, params, session])
  const author = !session || hasRole('author')
  const owner = scoped ? (author ? session : undefined) : signedAuthor()
  const [recent, setRecent] = useState<{ owner: typeof owner; book: Book }>()
  const latest = owner && owner === recent?.owner ? recent.book : undefined
  const [text, edit] = useState(() => returnOpening() || waitingText() || (!scoped && !signedAuthor() ? currentTrial()?.seed : '') || '')
  // Going back from login restores the input but cancels the old submission.
  useEffect(() => { abandonEntry() }, [])
  const [bookmarks, update] = useState(readBookmarks)
  const { prefs } = usePreferences()
  const [chosenMode, setFull] = useState<boolean | undefined>(() =>
    !scoped && !signedAuthor() ? currentTrial()?.full : undefined)
  const full = chosenMode ?? (prefs.writingMode === 'full')
  const [menu, showMenu] = useState<'mode' | 'ideas' | 'navigation' | 'scene'>()
  const [sheet, open] = useState<Sheet>()
  const [offset, rotate] = useState(0)
  const [quiet, hide] = useState(false)
  const [notice, warn] = useState<'' | 'empty' | 'draft' | 'saved' | 'unavailable'>('')
  const [composing, setComposing] = useState(false)
  const [loadingStudio, setPending] = useState(false)
  const [leaving, transfer] = useTransition()
  const pending = loadingStudio || leaving
  const [slow, setSlow] = useState(false)
  const sending = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const home = useRef<HTMLDivElement>(null)
  const ended = useRef(-Infinity)
  const sample = params.get('view')
  useEffect(() => {
    // Read only the signed author's book list. Opening a project never sends an opening.
    if (!owner || sample) return
    let current = true
    void readWorkspace().then(({ books }) => {
      if (!current) return
      const book = books.filter(b => !b.state || b.state === 'active')
        .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0]
      setRecent(book ? { owner, book } : undefined)
    }).catch(() => { if (current) setRecent(undefined) })
    return () => { current = false }
  }, [owner, sample])
  const hasSession = !scoped || !!session
  const start = useStoryStart(home, area, !!text, author && !quiet && !sample && !sheet)
  const label = !hasSession && !invitation ? tr('登录', 'Sign in') : hasRole('admin') ? tr('管理工作区', 'Admin')
    : hasRole('reviewer') ? tr('受托复核', 'Reviews') : tr('进入工作台', 'Open studio')
  const notices = {
    empty: tr('写下一句话，或从灵感里选一个开头。', 'Write a line or pick a story idea.'),
    unavailable: tr('没能打开创作页。开头还在，请重试。', 'Could not open the writing space. Your text is here. Try again.'),
    draft: tr('浏览器暂时无法保存草稿，请先复制开头再试。', 'Your draft could not be saved. Copy your opening before trying again.'),
    saved: tr('收藏仅保留到本页关闭。', 'Saved ideas will be lost when you close this page.'),
  }
  const hasOpening = /[^\s\u200b-\u200f\u2060\ufeff]/u.test(text)
  const retry = notice === 'draft' || notice === 'unavailable'
  const sendState = pending ? 'pending' : composing ? 'disabled' : hasOpening ? (retry ? 'retry' : 'ready')
    : notice === 'empty' ? 'guide' : 'disabled'
  const canSend = sendState === 'ready' || sendState === 'retry'
  const sendLabel = pending ? tr('正在打开创作页', 'Opening the writing space') :
    retry ? tr('重试', 'Try again') : tr('开始创作', 'Start writing')
  const modes = [tr('一起构思', 'Brainstorm'), tr('全权委托', 'Delegate')]
  const wide = quiet ? tr('返回首页', 'Back to home') : tr('只看风景', 'View landscape')
  // Some mobile keyboards shrink only the visual viewport. Keep the bottom
  // controls in view while writing and leave pinch zoom to the browser.
  useEffect(() => {
    const viewport = window.visualViewport
    const el = home.current
    if (!viewport || !el) return
    function size() {
      if (!viewport || !el) return
      if (viewport.scale === 1 && innerHeight - viewport.height > 90 && document.activeElement === area.current) {
        el.style.setProperty('--writing-height', viewport.height + 'px')
        el.scrollTop = el.scrollHeight
      } else el.style.removeProperty('--writing-height')
    }
    viewport.addEventListener('resize', size)
    return () => viewport.removeEventListener('resize', size)
  }, [sample])
  useLayoutEffect(() => {
    const entry = area.current
    if (!entry) return
    function fit() {
      if (!entry) return
      entry.style.height = 'auto'
      entry.style.height = entry.scrollHeight + 'px'
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [text, quiet, sample])
  useEffect(() => {
    if (sheet) dialog.current?.showModal()
    else dialog.current?.close()
  }, [sheet])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      hide(false)
      showMenu(undefined)
    }
    function outside(e: PointerEvent) {
      // Dismiss the scene picker on click so the same tap cannot also start writing.
      if (!(e.target instanceof Element && e.target.closest('[data-menu]'))) {
        showMenu(current => current === 'scene' ? current : undefined)
      }
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('pointerdown', outside)
    }
  }, [])
  function chooseMood(next: Mood) {
    setMood(next)
    if (params.has('scene')) {
      const search = new URLSearchParams(params)
      search.delete('scene')
      set(search, { replace: true })
    }
  }
  async function sendOpening() {
    if (pending || sending.current || composing || start.state !== 'open') return
    if (!hasOpening) {
      warn('empty')
      area.current?.focus()
      return
    }
    if (invitation) {
      showMenu(undefined)
      navigate('#studio-login')
      return
    }
    // Keep the draft mounted until the destination can take it. A cached
    // route opens immediately. Lock synchronously, even for two Enter events.
    sending.current = true
    setPending(true)
    showMenu(undefined)
    warn('')
    const field = area.current
    const from = location.href
    const owner = scoped ? session : signedAuthor()
    const timer = window.setTimeout(() => setSlow(true), 300)
    try {
      await loadStudio()
      if (!field?.isConnected || location.href !== from || owner !== (scoped ? activeAccess() : signedAuthor())) return
      transfer(() => go(full ? 'full' : 'write'))
    } catch {
      warn('unavailable')
      field?.focus({ preventScroll: true })
    } finally {
      window.clearTimeout(timer)
      sending.current = false
      setPending(false)
      setSlow(false)
    }
  }
  function enterAfterLogin() {
    // Signing in is not a send. Leave an existing trial intact and carry only new input.
    const draft = text === currentTrial()?.seed ? '' : text
    const path = enterStudio('studio', draft)
    transfer(() => navigate(path, { replace: true, state: { fromHomeLogin: true } }))
  }
  function go(dest: Destination, replaceDraft = false) {
    const carry = dest === 'write' || dest === 'full'
    try {
      if (invitation) {
        showMenu(undefined)
        navigate(dest === 'shelf' ? '#shelf-login' : '#login', { replace: prompt })
        return
      }
      if (!scoped && !signedAuthor()) {
        showMenu(undefined)
        if (dest === 'shelf') navigate('#shelf-login')
        else if (carry) {
          const last = currentTrial()
          if (!replaceDraft && last && last.seed !== text.trim() &&
            (last.seed || last.follow.trim() || last.chapter?.body.trim())) {
            open('replace')
            return
          }
          navigate(startTrial(text.trim(), dest === 'full', english))
        } else navigate(studioPath)
        return
      }
      if (dest === 'studio' && prefs.startup === 'recent' && latest) {
        abandonEntry()
        navigate(studioPath + '?project_id=' + encodeURIComponent(latest.id))
        return
      }
      navigate(enterStudio(dest, carry ? text.trim() : ''))
    } catch {
      warn('draft')
      area.current?.focus({ preventScroll: true })
    }
  }
  function bookmark(item: string) {
    const next = bookmarks.includes(item) ? bookmarks.filter(v => v !== item) : [...bookmarks, item]
    update(next)
    if (hasSession) {
      try { notes().set('prompts', JSON.stringify(next)) }
      catch { warn('saved') }
    }
  }
  if (sample === 'sample' || sample === 'process') return <Sample english={english} write={() => {
    if (author) { set({}); start.open() }
    else go('studio')
  }} />
  const showSheet = (s: Sheet) => {
    if (prompt || (!scoped && location.hash === '#login')) navigate({ hash: '' }, { replace: true })
    open(s)
    showMenu(undefined)
  }
  const read = (view: 'sample' | 'process') => { showMenu(undefined); set({ view }) }
  // Keep existing saved ideas stable across language switches.
  const ideaText = (item: string) => english ? englishIdeas[ideas.indexOf(item)] ?? item : item
  function promptRow(item: string) {
    const line = ideaText(item)
    const next = hasOpening ? text + (text.endsWith('\n') ? '' : '\n') + line : line
    const saved = bookmarks.includes(item)
    return <div className="fwPrompt" key={item}>
      <Button disabled={pending || next.length > 1200} onClick={() => {
        edit(next)
        warn('')
        dialog.current?.close()
        open(undefined)
        showMenu(undefined)
        start.open()
        area.current?.focus({ preventScroll: true })
      }}>{singleLine(line)}</Button>
      <Button aria-pressed={saved} aria-label={saved ? tr('取消收藏', 'Remove from saved ideas') : tr('收藏开头', 'Save idea')}
        onClick={() => bookmark(item)}>{saved ? <RiBookmarkFill /> : <RiBookmarkLine />}</Button>
    </div>
  }
  const saveHint = text.length > 1150 ? tr('开头最多 1200 字', 'Up to 1,200 characters') : !hasSession ?
    tr('访客收藏仅在本页保留', 'Saved on this page only') : scoped ?
      tr('仅本次登录可用', 'Saved for this session') : tr('保存在这台设备上', 'Saved on this device')
  function toggleTool(tool: 'mode' | 'ideas') {
    if (notice === 'empty') warn('')
    showMenu(menu === tool ? undefined : tool)
  }
  const links = <>
    {author && <div className="fwGroup">
      <h2>{singleLine(tr('我的空间', 'My space'))}</h2>
      <Button onClick={() => go('shelf')}>{singleLine(tr('我的作品', 'My stories'))}</Button>
      <Button onClick={() => showSheet('saved')}>{singleLine(tr('灵感收藏', 'Saved ideas'))}</Button>
    </div>}
    <div className="fwGroup">
      <h2>{singleLine(tr('示例故事', 'Sample story'))}</h2>
      <Button onClick={() => read('sample')} aria-label={tr('看示例 · 迟到十年的信', 'Read A Letter Ten Years Late')}>
        {singleLine(tr('迟到十年的信', 'A Letter Ten Years Late'))}</Button>
      <Button onClick={() => read('process')}>{singleLine(tr('创作过程', 'Behind the Story'))}</Button>
    </div>
    <div className="fwGroup fwWriting">
      <h2>{singleLine(author ? latest ? tr('继续写', 'Continue') : tr('开始创作', 'Start writing') : tr('工作区', 'Workspace'))}</h2>
      {author && (latest ? <Button className="fwResume" title={latest.title} disabled={pending}
        aria-label={tr('继续写 · ', 'Continue writing · ') + latest.title}
        onClick={() => {
          if (owner !== (scoped ? activeAccess() : signedAuthor())) return go('studio')
          abandonEntry()
          navigate(studioPath + '?project_id=' + encodeURIComponent(latest.id))
        }}><span className="cut">{latest.title}</span><RiArrowRightUpLine aria-hidden /></Button>
        : <Button disabled={pending} onClick={() => {
          showMenu(undefined)
          if (prompt || location.hash === '#login') navigate({ hash: '' }, { replace: true })
          start.open()
          area.current?.focus({ preventScroll: true })
        }}>{singleLine(tr('写个开头', 'Write an opening'))}</Button>)}
      <Button onClick={() => showSheet('guide')}>{singleLine(tr('使用指南', 'Writing guide'))}</Button>
    </div>
    {invitation && <div className="writerHome">
      <Button type="button" className="writerEntry" aria-label={tr('登录', 'Sign in')}
        aria-expanded={prompt} aria-haspopup="dialog" onClick={() => {
          showMenu(undefined)
          if (prompt) dismiss.current?.()
          else navigate('#login')
        }}>
        <span className="writerGuest"><RiUser3Line /></span>
        <span className="writerLabel">{tr('登录', 'Sign in')}</span>
      </Button>
    </div>}
    {hasSession && author && <Account english={english} dismissMenu={() => showMenu(undefined)}
      homeAuth={{ home, enter: enterAfterLogin, entering: leaving }} />}
  </>
  return <div className="fwHome scroll" ref={home} lang={english ? 'en' : 'zh-CN'} data-mood={mood}>
    <div className="fwValley" inert={studioLogin} onClick={menu === 'scene'
      ? () => showMenu(current => current === 'scene' ? undefined : current)
      : start.wake}>
      <Coast english={english} mood={mood} />
      {!quiet && <>
        <header className="fwMast">
          <div className="fwIdentity">
            <HomeSignature english={english} />
            <h1>{english ? singleLine('Some stories are worth keeping.') :
              <>有些故事<span className="fwComma">，</span>值得被留下<span className="fwStop">。</span></>}</h1>
          </div>
          <div data-menu="" className="fwLinks" role="navigation" aria-label={tr('首页导航', 'Home navigation')}>
            <Button aria-label={menu === 'navigation' ? tr('关闭菜单', 'Close menu') : tr('打开菜单', 'Open menu')}
              className="fwMenu" aria-expanded={menu === 'navigation'}
              onClick={() => showMenu(menu === 'navigation' ? undefined : 'navigation')}>{menu === 'navigation' ? <RiCloseLine /> : <RiMenuLine />}</Button>
            <div className={'fwColumns' + (menu === 'navigation' ? ' isOpen' : '')}>{links}</div>
            <Button type="button" className="fwEnter" aria-label={label} title={label}
              disabled={pending} onClick={() => go('studio')}>
              <span>{label}</span>
              <span>{hasSession && author ? tr('工作台', 'Studio') : label}</span>
            </Button>
            <Button type="button" className="fwLanguage" aria-label={tr('切换至英文', 'Switch to Chinese')}
              title={tr('English', '简体中文')} onClick={() => {
                setEnglish(!english); showMenu(undefined)
              }}>{tr('EN', '中文')}</Button>
          </div>
        </header>
        {start.cue && <Button type="button" className="fwBegin" aria-controls="storyStart">
          <RiQuillPenLine aria-hidden />{tr('轻点画面，开始写作', 'Tap anywhere to write')}</Button>}
        {author && <section className="fwStart" id="storyStart" data-state={start.state} inert={start.state !== 'open'}
          data-send={sendState} aria-label={tr('写下故事开头', 'Write your opening')}>
            <div className="fwLine">
              <GhostTextarea ref={area} rows={1} maxLength={1200} aria-label={tr('故事开头', 'Story opening')}
                placeholder={tr('写下故事的第一句…', 'Write the first line of your story…')} value={text}
                readOnly={pending} aria-describedby={notice || full ? 'opening-notice' : undefined}
                onChange={e => { edit(e.target.value); warn('') }}
                onCompositionStart={() => setComposing(true)}
                onCompositionEnd={() => { setComposing(false); ended.current = performance.now() }}
                onKeyDown={e => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing || composing || e.shiftKey) return
                  e.preventDefault()
                  if (!e.repeat && performance.now() - ended.current >= 500) void sendOpening()
                }} />
            </div>
            {(notice || full) && <p role="status" id="opening-notice">{notice ? notices[notice] :
              tr('进入工作台核对范围，确认后才开始。', 'Review and confirm the scope in the studio before writing starts.')}</p>}
            <div className="fwAssist" data-menu=""
              onBlur={e => {
                if ((menu === 'mode' || menu === 'ideas') && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) showMenu(undefined)
              }}
              onKeyDown={e => {
                if (e.key === 'Escape' && (menu === 'mode' || menu === 'ideas')) {
                  e.currentTarget.querySelector<HTMLButtonElement>('button[aria-expanded=true]')?.focus({preventScroll:true})
                }
              }}>
              <div className="fwMode">
                <Button disabled={pending} aria-controls="writing-modes" aria-expanded={menu === 'mode'} onClick={() => toggleTool('mode')}>
                  <RiQuillPenLine />{singleLine(modes[full ? 1 : 0])}<Chevron direction="up" /></Button>
                <div className="fwExtend" id="writing-modes" inert={menu !== 'mode'}>
                  <div className="fwClip"><div className="fwModes">{modes.map((name, i) =>
                    <Button key={name} aria-pressed={full === !!i} onClick={() => {
                      setFull(!!i); showMenu(undefined); area.current?.focus({preventScroll:true})
                    }}>{singleLine(name)}{full === !!i && <RiCheckLine />}</Button>)}</div></div>
                </div>
              </div>
              <Button className="fwIdeas" disabled={pending} aria-controls="writing-ideas" aria-expanded={menu === 'ideas'}
                onClick={() => toggleTool('ideas')}><RiLightbulbLine />{singleLine(tr('给我灵感', 'Ideas'))}<Chevron direction="up" /></Button>
              <div className="fwExtend fwIdeaPanel" id="writing-ideas" inert={menu !== 'ideas'}>
                <div className="fwClip"><div className="fwIdeaList">
                  <div className="fwIdeaTools">
                    <small>{singleLine(saveHint)}</small>
                    <Button onClick={() => rotate(offset ? 0 : 3)}><RiRefreshLine />{singleLine(tr('换一组', 'More ideas'))}</Button>
                    <Button aria-label={tr('关闭','Close')} onClick={e => {
                      showMenu(undefined)
                      e.currentTarget.closest('.fwAssist')?.querySelector<HTMLButtonElement>('.fwIdeas')?.focus({preventScroll:true})
                    }}><RiCloseLine /></Button>
                  </div>
                  {ideas.slice(offset, offset + 3).map(promptRow)}
                </div></div>
              </div>
              <Button className="fwSend" aria-label={sendLabel} disabled={!canSend} aria-busy={pending}
                title={pending || retry ? sendLabel : !canSend ? notices.empty :
                  invitation ? tr('登录后在工作台继续', 'Sign in to continue in the studio') :
                  !scoped && !signedAuthor() ? tr('在工作台开始创作', 'Start writing in the studio') :
                  full ? tr('核对委托范围与费用', 'Check the scope and cost') : hasSession ?
                  tr('发送给创作总监 · 本机演示', 'Send to your creative director · Local demo') :
                  tr('登录作者账号后发送给创作总监 · 本机演示', 'Sign in to send to your creative director · Local demo')}
                onClick={sendOpening}>
                {slow ? <RiLoader4Line className="fwSending" aria-hidden /> : retry
                  ? <RiRefreshLine aria-hidden /> : <RiArrowUpLine aria-hidden />}
              </Button>
            </div>
        </section>}
      </>}
      <footer className="fwFoot">
        {!quiet && <>
          <small>© <span className="fwYear">{new Date().getFullYear()} </span>Fictionwick</small>
          <ScenePicker mood={mood} english={english} choose={chooseMood}
            open={menu === 'scene'} setOpen={on => showMenu(on ? 'scene' : undefined)} />
          <Button onClick={() => showSheet('about')}>{tr('关于', 'About')}<span className="fwAboutName">Fictionwick</span></Button>
          <Button onClick={() => showSheet('privacy')}>{tr('隐私说明', 'Privacy')}</Button>
          <a href="https://github.com/liaowu-alex/Fictionwick" target="_blank" rel="noopener noreferrer">GitHub</a>
          {canAdjust && <Button className="fwTune" popoverTarget="home-layout" aria-label={tr('调整首页布局', 'Adjust home layout')} title={tr('调整首页布局', 'Adjust home layout')}>
            <RiEqualizerLine /><span>{tr('调整布局', 'Layout')}</span>
          </Button>}
        </>}
        <Button className="fwWide" aria-label={wide} title={wide}
          onClick={() => { showMenu(undefined); hide(!quiet) }}>{quiet ? <RiFullscreenExitLine /> : <RiFullscreenLine />}</Button>
      </footer>
    </div>
    {studioLogin && <StudioDialog key={invitation.generation}
      {...invitation} draft={text} dismiss={() => { clearReturn(); navigate({ hash: '' }, { replace: true }) }} />}
    {invitation && prompt && <HomeAuth key={invitation.generation} home={home} ref={dismiss} english={english} entering={invitation.entering}
      enter={enterAfterLogin} close={() => { clearReturn(); navigate({ hash: '' }, { replace: true }) }}
      invitation={invitation} draft={text} />}
    {canAdjust && <LayoutPanel english={english} home={home} />}
    <Dialog className="fwSheet" ref={dialog} onCancel={() => open(undefined)} aria-labelledby="fwSheetTitle"
      onClick={e => { if (e.target === e.currentTarget) open(undefined) }}>
      <div>
        <div className="spread">
          <h2 id="fwSheetTitle">{sheet && (english ? englishSheets : sheetTitles)[sheet]}</h2>
          <Button className="icon" aria-label={tr('关闭', 'Close')} onClick={() => open(undefined)}><RiCloseLine /></Button>
        </div>
        {sheet === 'replace' && <>
          <div className="fwNotes"><p>{tr('工作台还有未保存的内容。换开头会清除本页暂存的正文、选段和待发文字。', 'Starting over clears the manuscript, selection and unsent text saved in this tab.')}</p></div>
          <div className="spread">
            <Button onClick={() => go('studio')}>{tr('回到原稿', 'Return to draft')}</Button>
            <Button className="fwDiscard" onClick={() => {
              open(undefined)
              go(full ? 'full' : 'write', true)
            }}>{tr('清除并新写', 'Discard and start over')}</Button>
          </div>
        </>}
        {sheet && sheet !== 'saved' && sheet !== 'replace' && <div className="fwNotes">{release && english && sheet === 'privacy'
          ? <p>Typing and reading samples never start a task. Sign in to access your own workspace. Signing in won’t create a story or send your text. Sign out when you finish on a shared device.</p>
          : english ? <EnglishNotes sheet={sheet} /> : <HomeNotes sheet={sheet} />}</div>}
        {sheet === 'saved' && <>{bookmarks.length ? bookmarks.map(promptRow) :
          <p className="fwEmpty">{tr('还没有收藏。挑一句喜欢的开头，点旁边的书签留下它。', 'No saved ideas yet. Bookmark an opening you like to keep it here.')}</p>}
          <div className="spread"><small>{saveHint}</small>
            <Button disabled={pending} onClick={() => {
              dialog.current?.close(); open(undefined); start.open(); showMenu('ideas')
            }}><RiLightbulbLine />{tr('找灵感', 'Find ideas')}</Button></div></>}
      </div>
    </Dialog>
  </div>
}
