import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  RiBarChartBoxLine, RiBookMarkedLine, RiFileSearchLine, RiFolderOpenLine,
  RiMoreLine, RiPushpinLine, RiUnpinLine, RiStarFill, RiStarLine, RiEyeOffLine, RiArchive2Line,
} from '@remixicon/react'
import { useActivity } from '../../hooks/useStoryActivity'
import { hasRole } from '../../stores/access'
import { useBookPlacement } from '../../hooks/useBookPlacement'
import { notes } from '../../utils/requests'
import { BatchLinks } from '../Batches/BatchLinks'
import type { Book } from '../../types/workspace'
import { RailMenu } from './RailMenu'
import { coverIndex, MoreBooks, RailBook, RailGroup } from './StoryRail'

function lastEdited(date: string, now: number, english: boolean) {
  const time = new Date(date)
  const minutes = Math.floor((now - time.getTime()) / 60000)
  if (english && minutes < 1440) {
    if (minutes < 1) return 'just now'
    return minutes < 60 ? minutes + 'm ago' : Math.floor(minutes / 60) + 'h ago'
  }
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return minutes + ' 分钟前'
  if (minutes < 1440) return Math.floor(minutes / 60) + ' 小时前'
  return time.toLocaleDateString(english ? 'en-US' : 'zh-CN', {
    month: 'short', day: 'numeric', year: time.getFullYear() !== new Date(now).getFullYear() ? 'numeric' : undefined,
  })
}

export function phase(book: Book) {
  const local = notes(book.id)
  if (local.get('updated') === book.updated_at) return local.get('stage')
  return '更新于 ' + new Date(book.updated_at).toLocaleDateString('zh-CN')
}

// The values stored in notes are shared across languages. Only localize the visible label.
const stages: Record<string, string> = {
  候选待采纳: 'Draft ready', 候选待复核: 'Review needed', 整篇委托中: 'Writing in progress',
  候选待修: 'Revision needed', 旧候选仅供对照: 'Previous draft', 已有构思: 'Outline ready',
  讨论中: 'In discussion', 尚未开始: 'Not started',
}
export function stageLabel(status: string, english: boolean) {
  if (!english) return status
  if (status.startsWith('更新于 ')) return status.replace('更新于 ', 'Updated ')
  return stages[status] ?? status.replace(/^全文 ([\d,]+) 字$/, '$1 chars')
}

function description(book: Book, now: number, english: boolean, currentStage?: string) {
  const status = currentStage || phase(book)
  const time = lastEdited(book.updated_at, now, english)
  if (english) return !status || status.startsWith('更新于') ? 'Updated ' + time : stageLabel(status, true) + ' · ' + time
  if (!status || status.startsWith('更新于')) return time === '刚刚' ? '刚刚更新' : time + ' 更新'
  return status.replace(/^全文 /, '') + ' · ' + time
}

// Allocate only for visible works. A pin or a fresh timestamp must not reshuffle covers.
function presets(books: Book[]) {
  const result = new Map<string, number>()
  const used = new Set<number>()
  const changed = new Map<string, number>()
  for (const { id } of books) {
    const saved = notes(id).get('railPreset')
    if (!/^[0-7]$/.test(saved) || used.has(Number(saved))) continue
    used.add(Number(saved))
    result.set(id, Number(saved))
  }
  for (const { id } of books) {
    if (result.has(id)) continue
    let choice = coverIndex(id)
    while (used.has(choice) && used.size < 8) choice = (choice + 1) % 8
    used.add(choice)
    result.set(id, choice)
    changed.set(id, choice)
  }
  return { covers: result, changed }
}

export function RecentBooks({ books, activeId, currentStage, visit, shelf, closeDrawer, onShelf, refresh }: {
  books: Book[]; activeId?: string; currentStage?: string
  visit: (id: string) => void; shelf: () => void; closeDrawer: () => void; onShelf?: boolean
  refresh: () => Promise<void>
}) {
  const { english, t } = useLanguage()
  const activity = useActivity()
  const unread = activity?.unread
  const [params, setParams] = useSearchParams()
  const { moving, notice, move } = useBookPlacement(books, refresh)
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => tick(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  const [pins, setPins] = useState(() => new Set(books.filter(b => notes(b.id).get('pinned')).map(b => b.id)))
  const [error, warn] = useState('')
  const { recent, covers, changed, total } = useMemo(() => {
    // Keep running tasks discoverable, including those started in another
    // tab after a book was archived. Opening an inactive book never undoes a move.
    const ordered = books.filter(book => book.busy || !book.state || book.state === 'active')
      .sort((a, b) => Number(!!b.busy) - Number(!!a.busy) ||
        Number(!!unread?.has(b.id)) - Number(!!unread?.has(a.id)) ||
        Number(pins.has(b.id)) - Number(pins.has(a.id)) || Date.parse(b.updated_at) - Date.parse(a.updated_at))
    const current = ordered.find(book => book.id === activeId)
    const recent = ordered.slice(0, 8)
    if (current && !recent.includes(current) && !recent.at(-1)?.busy) recent[recent.length - 1] = current
    return { recent, total: ordered.length, ...presets(recent) }
  }, [books, activeId, pins, unread])
  useEffect(() => {
    try {
      for (const [id, choice] of changed) notes(id).set('railPreset', String(choice))
    } catch { /* Rendering the shelf does not require writable local storage. */ }
  }, [changed])

  function toggle(id: string, key: 'pinned' | 'favorite') {
    const store = notes(id)
    try {
      const add = !store.get(key)
      store.set(key, add ? 'yes' : '')
      if (key === 'pinned') {
        const next = new Set(pins)
        if (add) next.add(id)
        else next.delete(id)
        setPins(next)
      }
      warn('')
    } catch { warn(t('未能保存，请检查浏览器存储。', 'Couldn’t save. Check your browser storage.')) }
  }
  function show(id: string, view: string) {
    closeDrawer()
    setParams({ project_id: id, view, ...(view === 'history' ? { tab: 'process' } : {}) })
  }
  return <RailGroup name="recent" title={t('最近创作', 'Recent stories')} count={total} unread={!!activity?.showDots && !!unread?.size}>
    {notice}
    {error && <p role="alert">{error}</p>}
    {!total && !notice && <p className="noBooks">{books.length ? t('在「我的作品」中可找回已收起的作品。', 'Find hidden stories in My stories.')
      : t('写下第一篇故事后，就能从这里继续。', 'Start your first story and pick it up here.')}</p>}
    {recent.map(book => {
      const current = book.id === activeId
      const pinned = pins.has(book.id)
      return <RailBook key={book.id} book={book} title={book.title} current={current} pinned={pinned}
        cover={covers.get(book.id)!} visit={() => visit(book.id)}
        detail={book.busy ? t('任务进行中', 'Task in progress') : unread?.has(book.id) ? t('有新回复', 'New result') : description(book, now, english, current ? currentStage : undefined)}>
        <RailMenu label={t('《' + book.title + '》更多操作', 'More options for “' + book.title + '”')} className="bookMore" trigger={<RiMoreLine />}>
          {close => {
            const starred = !!notes(book.id).get('favorite')
            return <>
              <div className="railMenuTitle cut" title={book.title}>{book.title}</div>
              <Button onClick={() => { close(); toggle(book.id, 'pinned') }}>
                {pinned ? <><RiUnpinLine />{t('取消置顶', 'Unpin')}</> : <><RiPushpinLine />{t('置顶', 'Pin')}</>}
              </Button>
              {!onShelf && <Button onClick={() => { close(); toggle(book.id, 'favorite') }}>
                {starred ? <><RiStarFill />{t('取消收藏', 'Unstar')}</> : <><RiStarLine />{t('收藏作品', 'Star story')}</>}
              </Button>}
              <Button className="removeRecent" disabled={book.busy || moving}
                onClick={() => { close(); void move(book, 'hidden') }}><RiEyeOffLine />{t('从最近移除', 'Hide from recent')}</Button>
              <div className="railRule" />
              <Button onClick={() => { close(); show(book.id, 'history') }}><RiFileSearchLine />{t('作品记录', 'Story history')}</Button>
              <Button onClick={() => { close(); show(book.id, 'memory') }}><RiBookMarkedLine />{t('故事记忆', 'Story memory')}</Button>
              <Button onClick={() => { close(); show(book.id, 'sources') }}><RiFolderOpenLine />{t('创作资料', 'Sources')}</Button>
              <Button onClick={() => { close(); show(book.id, 'feedback') }}><RiBarChartBoxLine />{t('市场反馈', 'Market feedback')}</Button>
              {current && hasRole('author') && params.get('view') !== 'sources' && <BatchLinks projectId={book.id} />}
              <div className="railRule" />
              <Button className="archiveBook" disabled={book.busy || moving}
                onClick={() => { close(); void move(book, 'archived') }}><RiArchive2Line />{t('归档作品', 'Archive story')}</Button>
              {book.busy && <small className="railMenuTitle">{t('任务结束后即可移除或归档。', 'Hide or archive this story when the task finishes.')}</small>}
            </>
          }}
        </RailMenu>
      </RailBook>
    })}
    {total > recent.length && <MoreBooks shelf={shelf} />}
  </RailGroup>
}
