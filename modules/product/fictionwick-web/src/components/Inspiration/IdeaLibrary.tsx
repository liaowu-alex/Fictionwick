import { archiveSync, records, saveArchive } from '../../stores/archives'
import { useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { RiAddLine, RiArrowRightLine, RiBookmarkFill, RiBookmarkLine, RiCheckLine, RiCloseLine, RiEdit2Line, RiFileUploadLine, RiSearchLine } from '@remixicon/react'
import { IdeaImport, IdeaTags } from './IdeaImport'
import { Button, Input, Textarea } from '../../boardui'
import { useLanguage } from '../../i18n'
import { englishIdeas } from '../../pages/Home/homeCopy'
import { scoped } from '../../stores/access'
import { ideaLabels, ideaSummary, tagNames, validIdeas, type Inspiration } from '../../stores/inspirations'
import { ideas, readBookmarks } from '../../stores/storyIdeas'
import { notes } from '../../utils/requests'

const key = 'inspirations.v1'
const summaries = [
  ['一封迟到的退信，带出十年前的悬念', 'A returned letter raises a ten-year-old question'],
  ['把离别的留恋装进一只玻璃瓶', 'A glass jar holds the ache of leaving'],
  ['用一通电话让两代人的青春相遇', 'A phone call brings two generations together'],
  ['在熟悉的路上突然被人认错', 'Mistaken identity on a familiar route'],
  ['用一家人的等待写出空村', 'A village empties as one family waits'],
  ['从车站留下的名字写起，倒叙夏天', 'An abandoned name leads back to summer'],
]
function readCollection() {
  const rows: unknown = JSON.parse(notes().get(key) || '[]')
  if (!validIdeas(rows)) throw new Error('Invalid collection')
  return rows
}
const categories = Object.keys(ideaLabels)

export function IdeaEditor({ item, done, cancel }: {
  item: Inspiration; done: (item: Inspiration) => void; cancel: () => void
}) {
  const { t } = useLanguage()
  const [text, setText] = useState(item.text)
  const [summary, setSummary] = useState(item.summary)
  const [tags, choose] = useState(item.tags)
  const [error, warn] = useState('')
  const fallback = ideaSummary(text)
  const [identity] = useState(() => item.id || crypto.randomUUID())
  const [busy, lock] = useState(false)
  async function save() {
    if (busy || !text.trim() || !tags.length) return
    lock(true)
    try {
      const latest = readCollection()
      if (item.id && JSON.stringify(latest.find(row => row.id === item.id)) !== JSON.stringify(item)) {
        warn(t('这条灵感已在别处修改，请复制改动后重新打开。', 'This idea changed elsewhere. Copy your edits and reopen it.'))
        return
      }
      const next = { id: identity, tags, text: text.trim(), summary: summary.trim() || fallback }
      if (archiveSync) {
        if (!await saveArchive('inspiration', { tags, text: next.text, summary: next.summary }, next.id)) {
          warn(t('灵感未同步，请核对后重试。', 'Idea not synced. Check and try again.'))
          return
        }
      } else notes().set(key, JSON.stringify([next, ...latest.filter(row => row.id !== next.id)]))
      done(next)
    } catch { warn(t('保存失败，请先复制内容，再检查浏览器存储。', 'Couldn’t save. Copy your changes and check browser storage.')) }
    finally { lock(false) }
  }
  return <div className="ideaEditor">
    <label>{t('摘录', 'Excerpt')}
      <Textarea value={text} rows={5} aria-label={t('灵感摘录', 'Idea excerpt')}
        placeholder={t('贴一段原文，或记下喜欢的写法…', 'Paste a passage or describe a technique…')}
        onChange={e => setText(e.target.value)} />
    </label>
    <label>{t('摘要', 'Summary')}
      <Input value={summary} maxLength={100} aria-label={t('灵感摘要', 'Idea summary')}
        placeholder={fallback || t('留空时自动摘取前 48 字', 'Defaults to the first 48 characters')}
        onChange={e => setSummary(e.target.value)} />
    </label>
    <IdeaTags tags={tags} choose={choose} />
    <small>{archiveSync ? t('保存在本人账号，可在自己的作品间引用。', 'Saved to your account for use across your stories.') : scoped ? t('仅本次登录可用，可在自己的作品间引用。', 'Available across your stories for this session.') :
      t('保存在本机浏览器，单人版共用。只在引用并发送时交给总监。', 'Saved in this browser and shared in the local demo. Only selected references go to the director when you send.')}</small>
    {error && <p role="alert">{error}</p>}
    <div className="ideaActions">
      <Button onClick={cancel}>{t('取消', 'Cancel')}</Button>
      <Button className="primary" disabled={busy || !text.trim() || !tags.length} onClick={save}>
        {item.id ? t('保存修改', 'Save changes') : t('收藏灵感', 'Save idea')}
      </Button>
    </div>
  </div>
}

type Props = {
  actions?: HTMLDivElement | null
  search?: string; clear?: () => void; insert?: (text: string) => void
  attached: Inspiration[]; attach: (items: Inspiration[]) => void
}

export function IdeaLibrary({ search, clear, insert, attached, attach, actions }: Props) {
  const { t, english } = useLanguage()
  const [importing, showImport] = useState(false)
  const [editing, edit] = useState<Inspiration>()
  const [bookmarks, update] = useState(readBookmarks)
  const [collection, set] = useState(() => {
    try { return readCollection() } catch { return undefined }
  })
  const [browse, show] = useState(false)
  const [query, find] = useState('')
  const [tag, filter] = useState('')
  const [error, warn] = useState('')
  const [removing, remove] = useState('')
  const [picked, select] = useState<Inspiration[]>([])
  const id = useId()
  const openings = ideas.map((text, index) => ({
    id: 'opening-' + index, text: english ? englishIdeas[index] : text, tags: ['开头写法'],
    summary: t(summaries[index][0], summaries[index][1]),
  }))
  const saved = [...(collection ?? []), ...openings.filter((_, i) => bookmarks.includes(ideas[i]))]
  const term = (search ?? query).trim().toLowerCase()
  const suggest = !browse && !saved.length && !tag && !term
  const list = (browse || suggest ? openings : saved).filter(row =>
    (!tag || row.tags.includes(tag)) && [row.text, row.summary, tagNames(row.tags, english)]
      .some(value => value.toLowerCase().includes(term)))
  function clearFilters() { filter(''); find(''); clear?.() }
  function pick(item: Inspiration) {
    select(picked.some(ref => ref.id === item.id) ? picked.filter(ref => ref.id !== item.id) : [...picked, item])
  }
  const [busy, lock] = useState(false)
  async function toggle(row: Inspiration, opening?: string) {
    if (busy) return
    lock(true)
    try {
      if (opening) {
        const latest = readBookmarks()
        const next = bookmarks.includes(opening) ? latest.filter(s => s !== opening) : [...new Set([...latest, opening])]
        if (archiveSync) {
          const ids = records('favorites')[0]?.value.ids ?? []
          const updated = ids.includes(row.id) ? ids.filter(id => id !== row.id) : [...ids, row.id]
          if (!await saveArchive('favorites', { ids: updated })) {
            warn(t('收藏未同步，请核对后重试。', 'Bookmarks not synced. Check and try again.'))
            return
          }
        } else notes().set('prompts', JSON.stringify(next))
        update(next)
      } else {
        if (removing !== row.id) { remove(row.id); return }
        const latest = readCollection()
        if (JSON.stringify(latest.find(item => item.id === row.id)) !== JSON.stringify(row)) {
          warn(t('灵感已变更，请重新打开后核对。', 'This idea changed. Reopen it to review.'))
          return
        }
        const next = latest.filter(item => item.id !== row.id)
        if (archiveSync) {
          if (!await saveArchive('inspiration', null, row.id)) {
            warn(t('移除未同步，请核对后重试。', 'Removal not synced. Check and try again.'))
            return
          }
        } else notes().set(key, JSON.stringify(next))
        set(next)
        remove('')
      }
      if (!opening || bookmarks.includes(opening)) select(picked.filter(item => item.id !== row.id))
      warn('')
    } catch { warn(t('收藏未更新，请检查浏览器存储后重试。', 'Couldn’t update saved ideas. Check browser storage and try again.')) }
    finally { lock(false) }
  }
  if (editing) return <IdeaEditor item={editing} cancel={() => edit(undefined)} done={row => {
    set(readCollection())
    select(picked.map(entry => entry.id === row.id ? row : entry))
    clearFilters()
    show(false)
    edit(undefined)
  }} />
  const add = <Button className={actions ? 'primary ideaNew' : 'ideaNew'} disabled={!collection}
    onClick={() => edit({ id: '', tags: tag ? [tag] : [], text: '', summary: '' })}>
    <RiAddLine />{t('新增灵感', 'New idea')}
  </Button>
  return <section className="ideaLibrary" aria-label={t('灵感收藏', 'Saved ideas')}>
    {actions && createPortal(<>
      <Button className="libraryImport" disabled={!collection} onClick={() => showImport(true)}>
        <RiFileUploadLine />{t('导入灵感', 'Import ideas')}
      </Button>
      {add}
    </>, actions)}
    {importing && <IdeaImport tag={tag} cancel={() => showImport(false)} save={async items => {
      const next = [...items, ...readCollection()]
      if (archiveSync) {
        for (const { id, tags, text, summary } of items) {
          if (!await saveArchive('inspiration', { tags, text, summary }, id)) {
            set(readCollection())
            throw new Error('未同步')
          }
        }
      } else notes().set(key, JSON.stringify(next))
      set(next)
      clearFilters()
      show(false)
      warn('')
      showImport(false)
    }} />}
    <div className="shelf-ideaBar">
      <Button aria-pressed={!browse} onClick={() => { show(false); filter('') }}>{t('我的收藏', 'Saved')} <small>{saved.length}</small></Button>
      <Button aria-pressed={browse} onClick={() => { show(true); filter('') }}>{t('全部开头', 'All openings')}</Button>
      {actions === undefined && add}
    </div>
    {search === undefined && <div className="ideaSearch">
      <RiSearchLine /><Input type="search" aria-label={t('查找灵感', 'Search ideas')} value={query}
        placeholder={t('查找摘要、标签或原文', 'Search summaries, tags or excerpts')} onChange={e => find(e.target.value)} />
    </div>}
    {!browse && <div className="ideaCategory" role="group" aria-label={t('按写法筛选', 'Filter by technique')}>
      {['', ...categories].map(option => <Button key={option} aria-pressed={tag === option}
        onClick={() => filter(option)}>{option ? t(option, ideaLabels[option]) : t('全部', 'All')}</Button>)}
    </div>}
    {!collection && <p role="alert">{t('暂时读不到灵感，请检查浏览器存储。', 'Couldn’t read saved ideas. Check browser storage.')}</p>}
    {!!error && <p role="alert">{error}</p>}
    {suggest && <small className="ideaSuggest">{t('还没有收藏。新增一条灵感，或从下面的开头里挑一句。', 'Add your own idea or bookmark one of these openings.')}</small>}
    <div className="ideaResults scroll">
      {list.length ? <ul className="ideaRows">{list.map(row => {
        const index = openings.findIndex(entry => entry.id === row.id)
        const opening = ideas[index]
        const kept = !opening || bookmarks.includes(opening)
        const added = attached.some(item => item.id === row.id)
        const selected = picked.some(item => item.id === row.id)
        return <li key={row.id} className="ideaRow">
          <Button className="shelf-bookmark" aria-pressed={kept}
            aria-label={(kept ? t('取消收藏', 'Unsave ') : t('收藏开头', 'Save opening ')) + row.summary}
            onClick={() => toggle(row, opening)}>{kept ? <RiBookmarkFill /> : <RiBookmarkLine />}</Button>
          <div className="ideaBody">
            <strong>{row.summary}</strong>
            <span className="ideaTags">{tagNames(row.tags, english)}</span>
            {row.summary !== row.text && <p>{row.text}</p>}
          </div>
          <div className="ideaRowTools">
            {opening && insert && <Button className="shelf-use" onClick={() => insert(row.text)}>
              {t('填入草稿', 'Add to draft')}<RiArrowRightLine />
            </Button>}
            {opening && kept && !browse && <Button title={t('另存一份并编辑写法', 'Save an editable copy')}
              onClick={() => edit({ ...row, id: '' })}><RiEdit2Line />{t('另存', 'Copy')}</Button>}
            {!opening && <Button title={t('编辑灵感', 'Edit idea')} aria-label={t('编辑灵感', 'Edit idea') + ' ' + row.summary}
              onClick={() => edit(row)}><RiEdit2Line />{t('编辑', 'Edit')}</Button>}
            <Button className="ideaPick" disabled={added} aria-pressed={added || selected} onClick={() => pick(row)}
              aria-describedby={selected ? id : undefined}>
              {added || selected ? <RiCheckLine /> : <RiAddLine />}
              {added ? t('已引用', 'Attached') : selected ? t('已选', 'Selected') : t('引用', 'Use')}
            </Button>
          </div>
          {removing === row.id && <div className="ideaRemove">
            <span>{t('从收藏中移除这条灵感？', 'Remove this saved idea?')}</span>
            <Button onClick={() => remove('')}><RiCloseLine />{t('取消', 'Cancel')}</Button>
            <Button className="warning" onClick={() => toggle(row)}>{t('确认移除', 'Remove')}</Button>
          </div>}
        </li>
      })}</ul> : <div className="ideaNone">
        <p role="status">{tag || term ? t('没有匹配的灵感。', 'No matching ideas.') : t('还没有收藏。可以新增一段摘录，或收藏一个开头。', 'No saved ideas yet. Add an excerpt or bookmark an opening.')}</p>
        <Button className="accent" onClick={() => { clearFilters(); if (!tag && !term) show(true) }}>
          {tag || term ? t('清空筛选', 'Clear filters') : t('查看全部开头', 'View all openings')}
        </Button>
      </div>}
    </div>
    <div className="ideaActions" data-picked={!!picked.length}>
      <small>{picked.length ? t('保留输入框原文，发送前可移除。', 'Keeps your text. Remove references before sending if needed.') :
        archiveSync ? t('收藏保存在本人账号。', 'Saved to your account.') : scoped ? t('收藏仅在本次登录期间保留。', 'Saved ideas last until you sign out.') : t('保存在本机浏览器，单人版共用。', 'Shared in this browser’s local demo.')}</small>
      <Button id={id} className="primary" disabled={!picked.length} onClick={() => attach(picked)}>
        {t('放入对话', 'Add to chat')}{picked.length ? ' · ' + picked.length : ''}
      </Button>
    </div>
  </section>
}
