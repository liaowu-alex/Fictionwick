import { useLanguage } from '../../i18n'
import { DeskAppearance } from './DeskAppearance'
import { Button } from '../../boardui'
import { deskCandidates } from '../../utils/candidates'
import { commissionedCandidate } from '../../types/liveCommission'
import { useLocation, useNavigate } from 'react-router'
import signature from '../../assets/signature.svg'
import swallow from '../../assets/swallow.png'
import { BatchLinks } from '../Batches/BatchLinks'
import { Account } from '../../pages/Profile/Account'
import { useAccess } from '../../stores/AccessProvider'
import { hasRole, scoped, soloPrefix } from '../../stores/access'
import { getPreferences } from '../../pages/Profile/preferences'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { enterStudio } from '../../stores/entrance'
import { RailBook, RailGroup, RailStart, coverIndex } from './StoryRail'
import { InspirationDialog } from '../Inspiration/Inspiration'
import { RecentBooks } from './RecentBooks'
import { ColumnHost } from './ColumnDividers'
import {
  RiBarChartBoxLine,
  RiCoinsLine, RiFolderOpenLine, RiMenuLine, RiSettings3Line, RiSideBarLine, RiFileSearchLine, RiHomeLine,
} from '@remixicon/react'
import { useTools } from '../../router/useTools'
import { StoryActivity, useStoryActivity } from '../../hooks/useStoryActivity'
import { useWorkspace } from '../../stores/workspace'
import { lengthOf } from '../../utils/text'
import { notes } from '../../utils/requests'
export { phase } from './RecentBooks'

const Menu = createContext<ReactNode>(null)
export function ProjectMenu() {
  return useContext(Menu)
}
export function Header({ children, showMenu = true }: { children: ReactNode; showMenu?: boolean }) {
  return <header className="top">{showMenu && <ProjectMenu />}{children}</header>
}

export function BrandMark() {
  return <img className="fwBird" alt="" src={swallow} />
}

export function Shell({ children, shelf, returnId }: {
  children: ReactNode; shelf: boolean; returnId?: string
}) {
  const { t, mood } = useLanguage()
  const tools = useTools()
  const { hash, search } = useLocation()
  const readingStory = !shelf && !tools.tool && hash !== '#skills'
  const navigate = useNavigate()
  const session = useAccess()
  const [studio, setStudio] = useState<HTMLDivElement | null>(null)
  const [main, setMain] = useState<HTMLElement | null>(null)
  const admin = hasRole('admin')
  const { guest, commission, data: { books: initialBooks, project, active_job_id }, open, draft, edit, busy, refresh } = useWorkspace()
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 999px)').matches)
  const [collapsed, setCollapsed] = useState(() => getPreferences().rememberLayout && (scoped ? notes().get('railCollapsed')
    : sessionStorage.getItem(soloPrefix + '.studio.collapsed')) === 'yes')
  useEffect(() => {
    const reset = () => setCollapsed(false)
    window.addEventListener('fictionwick:layout-reset', reset)
    return () => window.removeEventListener('fictionwick:layout-reset', reset)
  }, [])
  function toggleRail(show: boolean) {
    if (mobile) return setDrawer(show)
    setCollapsed(!show)
    if (!getPreferences().rememberLayout) return
    if (scoped) notes().set('railCollapsed', show ? '' : 'yes')
    else sessionStorage.setItem(soloPrefix + '.studio.collapsed', show ? 'no' : 'yes')
  }
  const [drawer, setDrawer] = useState(false)
  const activity = useStoryActivity(initialBooks, !admin && (!guest || guest.signed),
    readingStory && !guest && !drawer ? project?.id : undefined)
  const books = activity?.books ?? initialBooks
  const hasUnread = !!activity?.showDots && !!activity.unread.size
  const candidates = project && deskCandidates(project.candidates, active_job_id)
  const gathering = !admin && !tools.tool && !shelf &&
    !(guest && project) && !project?.revision.chapters.some(c => c.body.trim()) && !candidates?.length
  const hidden = mobile ? !drawer : collapsed
  useEffect(() => {
    const media = matchMedia('(max-width: 999px)')
    function resize() { setMobile(media.matches); setDrawer(false) }
    function escape(e: KeyboardEvent) { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setDrawer(false) }
    media.addEventListener('change', resize)
    window.addEventListener('keydown', escape)
    return () => {
      media.removeEventListener('change', resize)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  function leaveSkills() {
    if (hash === '#skills') navigate({ search, hash: '' }, { replace: true })
  }
  function visit(id?: string, showShelf = false) {
    setDrawer(false)
    // Another tab can finish a job while this editor still shows the same URL.
    if (id && !guest && !showShelf && readingStory && id === project?.id && activity?.unread.has(id)) {
      void refresh()
      return
    }
    if (guest && shelf && !id && !showShelf) return navigate({ search: '', hash: '' })
    if (guest && !id && !showShelf) leaveSkills()
    open(id, showShelf)
  }

  function chooseIdea(text: string) {
    setDrawer(false)
    if (shelf || tools.tool) {
      navigate(enterStudio('studio', text))
      return
    }
    if (guest?.trial.passage) {
      guest.warn(t('请先取消引用，再把这句话加到对话草稿。', 'Clear the quote before adding an idea.'))
      return
    }
    if (!draft.split('\n').includes(text)) {
      const next = draft.trim() ? draft + '\n' + text : text
      if (guest && next.length > 1200) return guest.warn(t('加上这句会超过 1200 字。请先缩短草稿。', 'Shorten your draft to stay within 1,200 characters.'))
      edit(next)
    }
    leaveSkills()
    requestAnimationFrame(() => studio?.querySelector<HTMLTextAreaElement>('.composer:not(.manual) textarea')?.focus())
  }
  const length = project && lengthOf(project.revision.chapters)
  const current = candidates?.filter(c => c.base_id === project?.revision.id)
  const liveId = commission?.task?.id ?? commission?.info?.job_id
  const best = project && commissionedCandidate(project, commission?.task)
  const ready = current?.filter(c => c.status === 'ready' && (c.job_id !== liveId || c.id === best?.id))
  const stage = ready?.length ? ready.some(c => !project?.holds?.some(h => h.target_id === c.id))
    ? '候选待采纳' : '候选待复核'
    : current?.some(c => c.scope === 'full' && c.status === 'needs_revision') ? '整篇委托中'
    : current?.some(c => c.status === 'needs_revision') ? '候选待修'
    : candidates?.some(c => c.status === 'ready' || c.status === 'needs_revision') ? '旧候选仅供对照'
    : length ? '全文 ' + length.toLocaleString('zh-CN') + ' 字' : project?.plans.length ? '已有构思'
    : project?.messages.length || project?.idea ? '讨论中' : '尚未开始'
  useEffect(() => {
    if (!guest && project) {
      notes(project.id).set('stage', stage)
      notes(project.id).set('updated', project.updated_at)
    }
  }, [guest, project, stage])

  return <StoryActivity.Provider value={activity}><div ref={setStudio} inert={!!guest && busy} data-writing-scene={admin ? undefined : mood} className={'studio' + (collapsed ? ' collapsed' : '') + (drawer ? ' drawer' : '') + (gathering ? ' gathering' : '')}>
    {drawer && <div aria-hidden className="shade" onClick={() => setDrawer(false)} />}
    <nav id="studio-rail" inert={hidden} aria-label={admin ? 'Admin workspace' : t('项目与设置', 'Projects and settings')}>
      <div className={admin ? 'rail' : 'rail storyRail'}>
        {admin ? <>
        <div className="brand">
          <Button aria-label={t('Fictionwick 首页', 'Fictionwick home')} title={t('返回首页', 'Back home')} onClick={() => navigate('/')}><img className="fwBrand" src={signature} alt="Fictionwick" /></Button>
          <Button aria-label={t('收起项目栏', 'Collapse sidebar')} title={t('收起项目栏', 'Collapse sidebar')} className="icon" aria-controls="studio-rail"
            aria-expanded={!hidden} onClick={() => toggleRail(false)}>
            <RiSideBarLine />
          </Button>
        </div>
        <div className="links management">
          <h3>Admin workspace</h3>
          <Button aria-current={!tools.tool ? 'page' : undefined} onClick={() => visit()}><RiHomeLine />Admin home</Button>
          <BatchLinks />
          <Button aria-current={tools.tool === 'old' ? 'page' : undefined}
            onClick={() => { setDrawer(false); tools.visit('old') }}><RiFolderOpenLine />Legacy story cards</Button>
          <Button aria-current={tools.tool === 'legacy' ? 'page' : undefined}
            onClick={() => { setDrawer(false); tools.visit('legacy') }}><RiFileSearchLine />Legacy library checks</Button>
          <Button aria-current={tools.tool === 'evaluations' ? 'page' : undefined}
            onClick={() => { setDrawer(false); tools.visit('evaluations') }}><RiBarChartBoxLine />Search evaluation</Button>
        </div>
        <div className="links bottom">
          <Button aria-current={tools.tool === 'models' ? 'page' : undefined}
            onClick={() => { setDrawer(false); tools.visit('models') }}><RiSettings3Line />Model settings</Button>
          <Button aria-current={tools.tool === 'cost' ? 'page' : undefined}
            onClick={() => { setDrawer(false); tools.visit('cost') }}><RiCoinsLine />Usage and billing</Button>
          {session && <Button onClick={session.exit}>Switch accounts</Button>}
          <small className="localMode">Local demo · No external requests</small>
        </div>
        </> : <>
          <div className="railScroll scroll">
            <RailStart dismiss={() => setDrawer(false)} collapse={() => toggleRail(false)} start={() => visit()}
              busy={busy} shelf={guest && !guest.signed ? undefined : () => visit(returnId, true)} onShelf={shelf} />
            {guest && project && <RailGroup name="trial" title={t('当前作品', 'Current story')}>
              <RailBook title={project.title} current={readingStory} cover={coverIndex(guest.trial.id)}
                detail={length + t(' 字 · 本页暂存', ' chars · This tab only')} visit={() => {
                  setDrawer(false)
                  if (shelf) return navigate({ search: '', hash: '' })
                  leaveSkills()
                  studio?.querySelector('.manuscript')?.scrollTo({ top: 0 })
                }} />
            </RailGroup>}
            {guest && !guest.signed ? <RailGroup name="sample" title={t('示例故事', 'Sample story')}>
              <RailBook title={t('迟到十年的信', 'A Letter Ten Years Late')} detail={t('短篇小说 · 五章', 'Short story · 5 chapters')}
                cover={project && coverIndex(guest.trial.id) === 0 ? 1 : 0}
                visit={() => navigate('/?view=sample')} />
            </RailGroup> : <RecentBooks books={books} activeId={readingStory ? returnId : undefined} currentStage={project ? stage : undefined}
              refresh={refresh} onShelf={shelf} visit={visit} shelf={() => visit(returnId, true)}
              closeDrawer={() => setDrawer(false)} />}
          </div>
          <DeskAppearance />
          <Account key={guest?.signed ? 'signed' : 'account'} guestLogin={guest?.login} books={books} dismissMenu={() => setDrawer(false)} />
        </>}
      </div>
    </nav>
    <main ref={setMain} inert={mobile && drawer}>
      <Menu.Provider value={<>
        {hidden && <Button className="icon railLauncher" data-unread={hasUnread || undefined} aria-label={hasUnread ? t('打开项目栏，有新回复', 'Open sidebar, new results') : t('打开项目栏', 'Open sidebar')} title={t('展开项目栏', 'Expand sidebar')}
          aria-controls="studio-rail" aria-expanded={false} onClick={() => toggleRail(true)}><RiMenuLine /></Button>}
        {gathering && hidden && <Button className="letterHome" aria-label={t('Fictionwick 首页', 'Fictionwick home')} title={t('返回首页', 'Back home')}
          onClick={() => navigate('/')}><img src={signature} alt="Fictionwick" /></Button>}
      </>}>
        <ColumnHost.Provider value={main}>{children}</ColumnHost.Provider>
      </Menu.Provider>
    </main>
    {!admin && <InspirationDialog insert={chooseIdea} attached={() => {
      if (tools.tool) open(project?.id)
      else leaveSkills()
    }} />}
  </div></StoryActivity.Provider>
}
