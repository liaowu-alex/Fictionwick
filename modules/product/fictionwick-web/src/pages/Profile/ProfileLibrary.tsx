import { useEffect, useState } from 'react'
import { RiArrowRightUpLine, RiQuillPenLine, RiStarFill } from '@remixicon/react'
import { Button } from '../../boardui'
import { coverIndex } from '../../components/Shell/StoryRail'
import { useLanguage } from '../../i18n'
import { readWorkspace } from '../../services/workspaces'
import { studioPath } from '../../stores/entrance'
import { validIdeas } from '../../stores/inspirations'
import { readBookmarks } from '../../stores/storyIdeas'
import type { Book } from '../../types/workspace'
import { notes } from '../../utils/requests'

const shelf = studioPath + '?view=shelf'
function savedIdeas() {
  try {
    const saved: unknown = JSON.parse(notes().get('inspirations.v1') || '[]')
    if (validIdeas(saved)) return saved.length + readBookmarks().length
  } catch { /* Unavailable browser storage is not a count of zero. */ }
}

type Tab = 'recent' | 'completed' | 'starred'
export function ProfileLibrary({ books, open }: { books?: Book[]; open: (url: string) => void }) {
  const { t } = useLanguage()
  const [loaded, setLoaded] = useState<Book[]>()
  const [error, warn] = useState(false)
  const [attempt, retry] = useState(0)
  const [tab, filter] = useState<Tab>('recent')
  useEffect(() => {
    if (books) return
    const controller = new AbortController()
    const { signal } = controller
    void readWorkspace(undefined, undefined, signal).then(result => {
      if (!signal.aborted) setLoaded(result.books)
    }).catch(() => { if (!signal.aborted) warn(true) })
    return () => controller.abort()
  }, [books, attempt])
  if (error && !books) return <p role="alert">{t('暂时读不到作品。', 'Couldn’t load your stories. ')}<Button onClick={() => { warn(false); retry(attempt + 1) }}>{t('重新加载', 'Retry')}</Button></p>
  const source = books ?? loaded
  if (!source) return <p role="status">{t('正在读取作品…', 'Loading stories…')}</p>
  const sorted = [...source].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
  const lists = {
    recent: sorted.filter(b => !b.state || b.state === 'active').slice(0, 5),
    completed: sorted.filter(b => b.has_final),
    starred: sorted.filter(b => notes(b.id).get('favorite')),
  }
  const starred = new Set(lists.starred.map(b => b.id))
  const locale = t('zh-CN', 'en-US')
  const format = (n?: number) => n?.toLocaleString(locale) ?? '—'
  // A workspace served by an older backend doesn't have per-story totals.
  const chars = sorted.every(b => b.current_chars != null) ? sorted.reduce((sum, b) => sum + (b.current_chars ?? 0), 0) : undefined
  const finals = sorted.every(b => b.has_final != null) ? lists.completed.length : undefined
  const labels = { recent: t('最近创作', 'Recent'), completed: t('已完成', 'Finished'), starred: t('收藏作品', 'Starred') }
  const list = lists[tab]
  return <section className="writerWorks" aria-label={t('我的作品', 'My stories')}>
    <dl className="writerStats" aria-label={t('创作统计', 'Writing statistics')}>
      <div><dt>{t('作品总数', 'Stories')}</dt><dd>{format(sorted.length)}</dd></div>
      <div title={t('只统计当前正文，不含候选稿和历史版本。', 'Current manuscripts only, excluding proposals and past versions.')}>
        <dt>{t('正文字数', 'Characters')}</dt><dd>{format(chars)}</dd>
      </div>
      <div title={t('已标记终稿的作品', 'Stories with a final draft')}><dt>{labels.completed}</dt><dd>{format(finals)}</dd></div>
      <div><dt><Button onClick={() => open(shelf + '&part=ideas')}>{t('灵感收藏', 'Saved ideas')}<RiArrowRightUpLine /></Button></dt>
        <dd>{format(savedIdeas())}</dd></div>
    </dl>
    <div className="writerTabs">
      {(Object.keys(labels) as Tab[]).map(key => <Button key={key} aria-pressed={tab === key} onClick={() => filter(key)}>
        {labels[key]}
      </Button>)}
      <Button className="writerAll" aria-label={t('资产库', 'Library')} onClick={() => open(shelf)}>
        <span>{t('资产库', 'Library')}</span><RiArrowRightUpLine />
      </Button>
    </div>
    {list.length ? <ol>{list.map(book => {
      const date = new Date(book.updated_at)
      return <li key={book.id}><Button onClick={() => open(studioPath + '?project_id=' + encodeURIComponent(book.id))}>
        <span className="railCover" data-cover={notes(book.id).get('railPreset') || coverIndex(book.id)} aria-hidden />
        <strong className="cut">{book.title}{starred.has(book.id) && <RiStarFill aria-label={t('已收藏', 'Starred')} />}</strong>
        {book.current_chars != null && <small>{format(book.current_chars)} {t('字', 'chars')}</small>}
        {Number.isFinite(date.getTime()) && <time dateTime={book.updated_at}>{date.toLocaleDateString(locale, {year:'numeric',month:'short',day:'numeric'})}</time>}
        <RiArrowRightUpLine />
      </Button></li>
    })}</ol> : <div className="writerBlank">
      {tab === 'starred' ? <p>{t('在资产库点亮星标，作品就会出现在这里。', 'Star stories in your library to see them here.')}</p>
        : tab === 'completed' ? <p>{finals == null ? t('暂时无法读取终稿状态。', 'Final draft status isn’t available.')
          : t('在作品记录里标记终稿后，作品会出现在这里。', 'Mark a version as final in story history to see it here.')}</p>
        : sorted.length ? <>
          <p>{t('最近没有创作中的作品。', 'No recent stories in progress.')}</p>
          <Button onClick={() => open(shelf)}>{t('查看我的作品', 'View my stories')}<RiArrowRightUpLine /></Button>
        </> : <>
          <p>{t('你的第一篇故事，会从哪里开始？', 'Where will your first story begin?')}</p>
          <Button className="primary" onClick={() => open(studioPath)}><RiQuillPenLine />{t('开始写作', 'Start writing')}</Button>
        </>}
    </div>}
  </section>
}
