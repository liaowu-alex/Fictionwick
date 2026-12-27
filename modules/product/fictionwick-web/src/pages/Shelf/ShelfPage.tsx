import { useLanguage } from '../../i18n'
import { Button, Input } from '../../boardui'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  RiAddLine, RiArrowLeftLine, RiArrowRightLine, RiCloseLine, RiFileUploadLine, RiHistoryLine,
  RiArchive2Line, RiEyeOffLine, RiFolderOpenLine, RiInboxUnarchiveLine, RiLightbulbLine, RiSearchLine, RiStarFill, RiStarLine,
} from '@remixicon/react'
import { useNavigate, useSearchParams } from 'react-router'
import { Header, phase } from '../../components/Shell/Shell'
import { stageLabel } from '../../components/Shell/RecentBooks'
import { coverIndex } from '../../components/Shell/StoryRail'
import { DeliveryDot } from '../../components/Shell/DeliveryDot'
import { useActivity } from '../../hooks/useStoryActivity'
import { useBookPlacement } from '../../hooks/useBookPlacement'
import { scoped } from '../../stores/access'
import { useWorkspace } from '../../stores/workspace'
import type { Book, BookState } from '../../types/workspace'
import { notes } from '../../utils/requests'
import { IdeaLibrary } from '../../components/Inspiration/IdeaLibrary'
import { ShelfIdeas } from './ShelfIdeas'
import { StoryImport } from './StoryImport'
import '../library.css'
import './shelf.css'

// Keep search terms out of URLs and persistent storage. The scoped cache is
// destroyed on logout, including when another tab switches accounts.
const soloSearch = new Map<string, string>()
function shelfState() {
  if (scoped) return notes()
  return { get: (key: string) => soloSearch.get(key) ?? '', set: (key: string, value: string) => soloSearch.set(key, value) }
}

type Filter = 'all' | 'stars' | 'archive' | 'hidden'

function BookEntry({ book, featured, starred, toggle, records, files, returning, move, moving }: {
  book: Book; featured: boolean; starred: boolean; toggle: () => void; records: () => void; files: () => void; returning: boolean
  move: (book: Book, state: BookState) => Promise<void>; moving: boolean
}) {
  const { english, t } = useLanguage()
  const { open } = useWorkspace()
  const date = new Date(book.updated_at)
  const stage = phase(book)
  const archived = book.state === 'archived'
  const hidden = book.state === 'hidden'
  const action = archived ? t('查看作品', 'View story') : !featured ? t('打开作品', 'Open') : stage === '讨论中' ? t('继续讨论', 'Resume chat') : t('继续写作', 'Keep writing')
  const favorite = starred ? t('取消收藏', 'Unstar') : t('收藏作品', 'Star story')
  const cover = notes(book.id).get('railPreset') || coverIndex(book.id)
  return <li data-story-id={book.id} className={featured ? 'shelf-entry shelf-featured' : 'shelf-entry'}>
    <span className="shelf-cover railCover" data-cover={cover} aria-hidden />
    <div className="shelf-info">
      {featured && <small>{returning ? t('刚才打开的作品', 'Last opened') : t('最近更新', 'Recently updated')}</small>}
      <h2><Button onClick={() => open(book.id)}>{book.title}</Button><DeliveryDot book={book} /></h2>
      <p>
        {book.busy && <span>{t('任务进行中', 'Task in progress')}</span>}
        {archived && <span>{t('已归档', 'Archived')}</span>}
        {hidden && <span>{t('已从最近移除', 'Hidden from recent')}</span>}
        {stage && !stage.startsWith('更新于') && <span>{stageLabel(stage, english)}</span>}
        <time dateTime={book.updated_at}>{t('更新于', 'Updated')} {date.toLocaleString(t('zh-CN', 'en-US'), {
          year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
        })}</time>
      </p>
    </div>
    <Button className="shelf-star" aria-label={favorite + t('《' + book.title + '》', ' “' + book.title + '”')}
      title={favorite} aria-pressed={starred} onClick={toggle}>{starred ? <RiStarFill /> : <RiStarLine />}</Button>
    <div className="shelf-actions">
      {archived || hidden ? <Button className="shelf-restore" disabled={moving}
        onClick={() => move(book, 'active')}><RiInboxUnarchiveLine />{archived ? t('恢复作品', 'Restore') : t('放回最近', 'Show in recent')}</Button> :
        <Button className="shelf-hide" disabled={moving || book.busy}
          title={book.busy ? t('任务结束后可移除', 'Hide after the task finishes') : t('从最近移除', 'Hide from recent')} aria-label={t('从最近移除《' + book.title + '》', 'Hide “' + book.title + '” from recent stories')}
          onClick={() => move(book, 'hidden')}><RiEyeOffLine /></Button>}
      {!archived && <Button className="shelf-archive" disabled={moving || book.busy}
        title={book.busy ? t('任务结束后可归档', 'Archive after the task finishes') : t('归档作品', 'Archive story')} aria-label={t('归档作品《' + book.title + '》', 'Archive “' + book.title + '”')}
        onClick={() => move(book, 'archived')}><RiArchive2Line /></Button>}
      <Button className="shelf-files" onClick={files}><RiFolderOpenLine />{t('创作成果', 'Files')}</Button>
      <Button onClick={records}><RiHistoryLine />{t('作品记录', 'History')}</Button>
      <Button className={featured ? 'primary' : 'shelf-enter'} onClick={() => open(book.id)}>
        {action}<RiArrowRightLine />
      </Button>
    </div>
  </li>
}

// A visitor can browse their local ideas without loading the author's library.
function TrialIdeas() {
  const [actions, setActions] = useState<HTMLDivElement | null>(null)
  const { t } = useLanguage()
  const navigate = useNavigate()
  const { inspirations, draft, edit, guest } = useWorkspace()
  const [warning, warn] = useState('')
  const back = () => navigate({ search: '', hash: '' })
  function insert(text: string) {
    if (guest?.trial.passage || guest?.trial.opinions?.open) {
      return warn(t('请先回到工作台完成选段。', 'Finish working on your selection first.'))
    }
    const next = draft.split('\n').includes(text) ? draft : draft.trim() ? draft + '\n' + text : text
    if (next.length > 1200) return warn(t('加上这句会超过 1200 字。', 'This would exceed 1,200 characters.'))
    edit(next)
    back()
  }
  return <>
    <Header><Button className="crumb" onClick={back}><RiArrowLeftLine />{t('返回工作台', 'Back to studio')}</Button></Header>
    <div className="scroll shelf-scroll"><section className="shelf-view">
      <div className="spread libraryHead">
        <h1>{t('灵感收藏', 'Saved ideas')}</h1>
        <div className="libraryActions" ref={setActions} />
      </div>
      <div className="shelf-openings">
        {warning && <p role="alert">{warning}</p>}
        <IdeaLibrary actions={actions} insert={insert} attached={inspirations.references} attach={items => {
          if (inspirations.replace([...inspirations.references, ...items])) back()
          else warn(t('未能引用灵感，请检查浏览器存储。', 'Check your browser storage and try again.'))
        }} />
      </div>
    </section></div>
  </>
}

export function ShelfPage() {
  const { guest } = useWorkspace()
  return guest ? <TrialIdeas /> : <Library />
}

function Library() {
  const [actions, setActions] = useState<HTMLDivElement | null>(null)
  const [importing, showImport] = useState(false)
  const { english, t } = useLanguage()
  const { data, open, refresh } = useWorkspace()
  const books = useActivity()?.books ?? data.books
  const { move, notice, moving } = useBookPlacement(books, refresh)
  const [params, setParams] = useSearchParams()
  const [cache] = useState(shelfState)
  const [search, setSearch] = useState(() => cache.get('shelf.search'))
  const [section, filter] = useState<Filter>(() => {
    const old = cache.get('shelf.filter')
    return old === 'archive' || old === 'stars' || old === 'hidden' ? old : 'all'
  })
  const browsingIdeas = params.get('part') === 'ideas'
  const [ideaSearch, findIdea] = useState('')
  const [error, warn] = useState('')
  const [stars, setStars] = useState(() => new Set(books.filter(b => notes(b.id).get('favorite')).map(b => b.id)))
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = scroll.current!
    const key = browsingIdeas ? 'shelf.scroll.ideas' : 'shelf.scroll'
    el.scrollTop = Number(cache.get(key)) || 0
    return () => { cache.set(key, String(el.scrollTop)) }
  }, [cache, browsingIdeas])
  const last = books.find(book => book.id === params.get('project_id'))
  const term = search.trim().toLowerCase()
  const archive = books.filter(book => book.state === 'archived')
  const hidden = books.filter(book => book.state === 'hidden')
  const selected = section === 'archive' ? archive : section === 'hidden' ? hidden :
    section === 'stars' ? books.filter(book => stars.has(book.id)) : books
  const matches = selected.filter(book => !term || [book.title, stageLabel(phase(book), english),
    book.state === 'archived' ? t('已归档', 'Archived') : book.state === 'hidden' ? t('已从最近移除', 'Hidden from recent') : '',
    book.busy ? t('任务进行中', 'Task in progress') : '',
  ].join(' ').toLowerCase().includes(term))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
  if (!term && section === 'all' && last) {
    matches.splice(matches.indexOf(last), 1)
    matches.unshift(last)
  }
  function query(value: string, next: Filter) {
    setSearch(value)
    filter(next)
    cache.set('shelf.search', value)
    cache.set('shelf.filter', next)
  }
  function showIdeas(visible: boolean) {
    if (visible === browsingIdeas) return
    const next = new URLSearchParams(params)
    if (visible) next.set('part', 'ideas')
    else next.delete('part')
    setParams(next)
  }
  const lookup = browsingIdeas ? ideaSearch : search
  const updateSearch = (value: string) => browsingIdeas ? findIdea(value) : query(value, section)
  function toggle(id: string) {
    const next = new Set(stars)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    try {
      notes(id).set('favorite', next.has(id) ? 'yes' : '')
      setStars(next)
      warn('')
    } catch { warn(t('收藏未保存，请检查浏览器存储。', 'Couldn’t save. Check your browser storage.')) }
  }
  const back = t('返回' + (last?.title || '工作台'), 'Back to ' + (last?.title || 'studio'))
  const create = <Button className="primary" onClick={() => open()}><RiAddLine />{t('写新故事', 'New story')}</Button>
  return <>
    <Header>
      <Button className="crumb" onClick={() => open(last?.id)}>
        <RiArrowLeftLine /><span className="cut" title={back}>{back}</span>
      </Button>
      <small className="actions muted">{scoped ? t('仅自己可见', 'Private') : t('本机工作区', 'Local workspace')}</small>
    </Header>
    <div className="scroll shelf-scroll" ref={scroll}>
      <section className="shelf-view">
        <div className="spread libraryHead">
          <h1>{browsingIdeas ? t('灵感收藏', 'Saved ideas') : t('资产库', 'Library')}</h1>
          <div className="libraryActions" ref={setActions}>
            {!browsingIdeas && <>
              <Button className="libraryImport" onClick={() => showImport(true)}>
                <RiFileUploadLine />{t('导入作品', 'Import story')}
              </Button>
              {!!books.length && create}
            </>}
          </div>
        </div>
        {importing && <StoryImport cancel={() => showImport(false)} />}
        <div className="shelf-tools libraryControls">
          <div className="shelf-filter" role="group" aria-label={t('筛选资产', 'Filter library')}>
            <Button aria-pressed={!browsingIdeas && section === 'all'} onClick={() => { showIdeas(false); query(search, 'all') }}>
              {t('我的作品', 'My stories')} <small>{books.length}</small>
            </Button>
            <Button aria-pressed={!browsingIdeas && section === 'stars'} onClick={() => { showIdeas(false); query(search, 'stars') }}>
              {t('仅看收藏', 'Starred')} <small>{stars.size}</small>
            </Button>
            <Button aria-pressed={!browsingIdeas && section === 'archive'} onClick={() => { showIdeas(false); query(search, 'archive') }}>
              {t('已归档', 'Archived')} <small>{archive.length}</small>
            </Button>
            {(hidden.length > 0 || section === 'hidden') &&
              <Button aria-pressed={!browsingIdeas && section === 'hidden'} onClick={() => { showIdeas(false); query(search, 'hidden') }}>
                {t('已移出', 'Hidden')} <small>{hidden.length}</small>
              </Button>}
            <Button className="shelf-ideas" aria-pressed={browsingIdeas} onClick={() => showIdeas(true)}>
              <RiLightbulbLine />{t('灵感', 'Ideas')}
            </Button>
          </div>
          {(!!books.length || browsingIdeas) && <div className="shelf-search">
            <RiSearchLine />
            <Input aria-label={browsingIdeas ? t('查找灵感', 'Search ideas') : t('查找作品', 'Search stories')}
              placeholder={browsingIdeas ? t('查找摘要、标签或原文', 'Search summaries, tags or excerpts') : t('按名称或状态查找', 'Title or status')} value={lookup}
              onChange={event => updateSearch(event.target.value)} />
            {lookup && <Button aria-label={t('清空搜索', 'Clear search')} onClick={() => updateSearch('')}><RiCloseLine /></Button>}
          </div>}
        </div>
        {browsingIdeas ? <ShelfIdeas actions={actions} search={ideaSearch} clear={() => findIdea('')} /> :
        !books.length ? <section className="shelf-empty">
          <div className="shelf-landscape" aria-hidden />
          <h2>{t('第一篇故事，想从哪里写起？', 'Where will your first story begin?')}</h2>
          <p>{t('从一句灵感开始，或把写到一半的故事带进来。', 'Start with a single line or bring a story you’ve already begun.')}</p>
          {create}
        </section> : <>
          {notice}
          {error && <p role="alert">{error}</p>}
          {!!matches.length ? <ul className="shelf-list">
            {matches.map((book, index) => <BookEntry key={book.id} book={book}
              featured={index === 0 && !term && section === 'all' && (!book.state || book.state === 'active')}
              returning={book.id === last?.id} move={move} moving={moving}
              starred={stars.has(book.id)} toggle={() => toggle(book.id)}
              files={() => setParams({ project_id: book.id, asset: 'files' })}
              records={() => setParams({ project_id: book.id, view: 'history', tab: 'process' })} />)}
          </ul> : <div className="shelf-none">
            <p role="status">{term ? t('没有找到相符的作品。', 'No matching stories.') : section === 'archive' ? t('暂时没有归档作品。', 'No archived stories yet.')
              : section === 'hidden' ? t('没有从最近创作移出的作品。', 'No hidden stories.') : t('还没有收藏，点作品旁的星标即可收藏。', 'No starred stories yet. Select the star beside a story to add it here.')}</p>
            <Button className="accent" onClick={() => query('', 'all')}>{t('查看全部作品', 'View all stories')}</Button>
          </div>}
          <small className="shelf-note"><RiStarLine />{scoped ? t('收藏仅在本页本次登录期间保留。', 'Stars are kept only for this session in this tab.') : t('收藏保存在本机浏览器。', 'Stars are saved in this browser.')}</small>
        </>}
      </section>
    </div>
  </>
}
