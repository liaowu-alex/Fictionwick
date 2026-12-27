import { Button } from '../boardui'
import { useLanguage } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { RiCloseLine } from '@remixicon/react'
import { setBookState } from '../services/workspaces'
import { explain } from '../utils/requests'
import type { Book, BookState } from '../types/workspace'

type Placement = { id: string; title: string; state: BookState; previous: BookState }

// The service owns placement, independently of the manuscript revision. Confirm
// a completed move against the refreshed list before offering to undo it.
export function useBookPlacement(books: Book[], refresh: () => Promise<void>) {
  const { t } = useLanguage()
  const lock = useRef(false)
  const [moving, setMoving] = useState(false)
  const [error, warn] = useState('')
  const [last, setLast] = useState<Placement>()
  const latest = last && books.find(book => book.id === last.id && book.state === last.state)
  useEffect(() => {
    if (last && !latest) setLast(undefined)
  }, [last, latest])

  async function move(book: Book, state: BookState, undo = false) {
    if (lock.current) return
    lock.current = true
    setMoving(true)
    setLast(undefined)
    warn('')
    try {
      const previous = book.state ?? 'active'
      await setBookState(book.id, state, previous)
      await refresh()
      if (!undo) setLast({ id: book.id, title: book.title, state, previous })
    } catch (reason) {
      warn(explain(reason))
      // A concurrent edit, a newly started task or a lost response may have
      // changed the authoritative list. Never replay the operation automatically.
      try { await refresh() } catch { /* The original error remains visible. */ }
    } finally {
      setMoving(false)
      lock.current = false
    }
  }

  const notice = moving || error || (last && latest) ? <div className="bookPlacement">
    <div role={error ? 'alert' : 'status'}>
      {moving ? t('正在整理作品…', 'Updating story…') : error || (last && <>
        <span className="cut" title={last.title}>{last.title}</span>
        {last.state === 'archived' ? t('已归档，可在「我的作品 → 已归档」找到。', 'Archived. Find it under My stories → Archived.')
          : last.state === 'hidden' ? t('已从最近移除，更新作品后会重新显示。', 'Hidden from recent stories until you update it.') : t('已恢复，按最近更新时间排列。', 'Restored and sorted by last update.')}
      </>)}
    </div>
    {!moving && <div>
      {last && latest && <Button className="undoPlacement" disabled={latest.busy && last.previous !== 'active'}
        onClick={() => move(latest, last.previous, true)}>{t('撤销', 'Undo')}</Button>}
      <Button aria-label={t('关闭整理提示', 'Dismiss update')} onClick={() => { warn(''); setLast(undefined) }}><RiCloseLine /></Button>
    </div>}
  </div> : null
  return { moving, notice, move }
}
