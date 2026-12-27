import { useLanguage } from '../../i18n'
import { Button, Input, Select } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  RiAddLine, RiArrowDownLine, RiArrowUpLine, RiBookOpenLine,
  RiCloseLine, RiFlag2Line, RiListOrdered2,
} from '@remixicon/react'
import { useWorkspace } from '../../stores/workspace'
import type { Draft } from '../../hooks/useDraft'
import type { Chapter } from '../../types/workspace'
import { count } from '../../utils/text'
import { notes } from '../../utils/requests'
import { chapterName } from './chapterName'
import './chapters.css'

type Panel = 'directory' | 'order' | 'insert'

function label(t: ReturnType<typeof useLanguage>['t'], number: number, title: string, body = '') {
  return t('第 ', 'Chapter ') + number + t(' 章 · ', ' · ') + chapterName(title, body)
}

function hasFlags(project: string, chapter: string) {
  try {
    const pins = JSON.parse(notes(project).get('pending-edits.' + chapter) || '[]')
    return Array.isArray(pins) && pins.length > 0
  } catch { return false }
}

export function ChapterBar({ draft, chapters, write, onReadAll }: {
  draft: Draft; chapters: Chapter[]; write?: () => void; onReadAll?: () => void
}) {
  const { t } = useLanguage()
  const { busy, save, data: { project }, guest } = useWorkspace()
  const [orderChanged, setOrderChanged] = useState(false)
  const numbered = project?.decisions.filter(d => d.active && d.scope === 'project' &&
    /第\s*[\d一二三四五六七八九十]+\s*章/.test(d.content)) ?? []
  const [title, setTitle] = useState('')
  const [panel, setPanel] = useState<Panel>()
  const [after, setAfter] = useState('')
  const [previous, inserted] = useState<Chapter[]>()
  const [error, setError] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const { select } = draft
  const current = draft.saved.id
  const disabled = busy || draft.dirty || draft.conflict || draft.saving
  const chapterNumber = chapters.findIndex(c => c.id === current) + 1
  const name = label(t, chapterNumber, draft.chapter.title, draft.saved.body)
  const outline = project?.plans.find(plan => plan.confirmed && !plan.stale)?.outline
  const planned = outline?.slice(chapters.length) ?? []

  function dismiss() {
    setPanel(undefined)
    trigger.current?.focus({ preventScroll: true })
  }
  function switchTo(id: string) {
    if (disabled) return
    select(id)
    dismiss()
  }
  function create(position: string, suggestion = '') {
    if (guest) {
      setPanel('directory')
      return
    }
    setTitle(suggestion)
    setAfter(position)
    setPanel('insert')
  }

  useEffect(() => {
    if (!previous) return
    const old = new Set(previous.map(c => c.id))
    const added = chapters.filter(c => !old.has(c.id))
    if (added.length === 1) select(added[0].id)
    inserted(undefined)
  }, [chapters, previous, select])

  useLayoutEffect(() => {
    const popup = sheet.current
    const bar = root.current
    if (!panel || !popup || !bar) return
    setError('')
    const position = () => {
      const bottom = bar.closest('.desk')?.getBoundingClientRect().bottom ?? innerHeight
      const space = Math.min(innerHeight, bottom) - bar.getBoundingClientRect().bottom - 20
      popup.style.setProperty('--contents-height', Math.max(90, space) + 'px')
    }
    position()
    const first = popup.querySelector<HTMLElement>('input, [aria-current=true]:enabled') ?? popup.querySelector('button')
    first?.focus({ preventScroll: true })
    if (panel !== 'insert') first?.scrollIntoView({ block: 'nearest' })
    function outside(event: Event) {
      if (!bar!.contains(event.target as Node)) setPanel(undefined)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    window.addEventListener('resize', position)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      window.removeEventListener('resize', position)
    }
  }, [panel])

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && panel) {
      event.stopPropagation()
      event.preventDefault()
      dismiss()
      return
    }
    if (event.key === 'ArrowDown' && event.target === trigger.current) {
      event.preventDefault()
      setPanel('directory')
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || panel === 'insert') return
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('.contentsJump:enabled')]
    const index = items.indexOf(event.target as HTMLButtonElement)
    if (index < 0) return
    event.preventDefault()
    const last = items.length - 1
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? last : index + (event.key === 'ArrowDown' ? 1 : -1)
    items[Math.max(0, Math.min(last, target))].focus()
  }

  async function move(index: number, by: number) {
    const order = chapters.map(c => c.id)
    order.splice(index + by, 0, ...order.splice(index, 1))
    if (await save({ kind: 'reorder', chapter_ids: order })) {
      setOrderChanged(true)
      setError('')
      const row = sheet.current?.querySelectorAll<HTMLButtonElement>('.contentsJump')[index + by]
      row?.focus()
    } else setError(t('顺序未更改，请核对当前稿后再试。', 'Order unchanged. Check your draft and try again.'))
  }
  const options = chapters.map((chapter, i) =>
    <option value={chapter.id} key={chapter.id}>{label(t, i + 1, chapter.title, chapter.body)}</option>)
  return <>
    <div className="chapterBar chapterNav row" ref={root} onKeyDown={handleKey}>
      <Button ref={trigger} className="chapterDirectory" title={t('目录', 'Contents')} aria-label={t('章节目录，', 'Contents, ') + name}
        aria-expanded={!!panel} aria-controls={panel ? panelId : undefined}
        onClick={() => panel ? dismiss() : setPanel('directory')}>
        <RiListOrdered2 /><span className="cut" title={name}>{t('目录', 'Contents')}</span><Chevron />
      </Button>
      {/* Keep the native chapter picker accessible to keyboard and assistive technology. */}
      <Select className="quickChapter" aria-label={t('切换章节', 'Switch chapters')} disabled={disabled}
        value={current} onFocus={() => setPanel(undefined)} onChange={event => switchTo(event.target.value)}>{options}</Select>
      <div className="chapterTools">
        {onReadAll && <Button className="readEntire" disabled={busy || draft.receiving || draft.conflict || draft.saving}
          title={t('连续阅读并直接编辑全文', 'Read and edit the whole story')}
          onClick={() => { setPanel(undefined); onReadAll() }}><RiBookOpenLine />{t('全文阅读', 'Read all')}</Button>}
        {!draft.dirty && <Button className="icon" title={guest ? t('保存作品后可新增章节', 'Save the story to add chapters') : t('新增章节', 'Add chapter')} aria-label={t('新增章节', 'Add chapter')} disabled={disabled}
          onClick={() => panel === 'insert' ? dismiss() : create(current)}><RiAddLine /></Button>}
        {write && !draft.dirty && <Button className="accent" disabled={disabled}
          onClick={() => { setPanel(undefined); write() }}>
          {draft.saved.body.trim() ? t('续写本章', 'Continue') : t('起草本章', 'Draft')}</Button>}
        {draft.dirty && <Button className="primary" disabled={draft.conflict || busy || draft.saving}
          title={t('编辑时可按 ⌘ S 或 Ctrl S 保存修改', 'Press ⌘ S or Ctrl S to save your edits')}
          onClick={() => { setPanel(undefined); void draft.submit() }}>{draft.edits.length > 1 ? t('保存全文', 'Save all') : t('保存本章', 'Save')}</Button>}
      </div>
      {panel && <div className="contentsSheet" ref={sheet} id={panelId}
        role="group" aria-label={panel === 'insert' ? t('新增章节', 'Add chapter') : t('章节目录', 'Contents')}>
        <header>
          <strong>{panel === 'insert' ? t('新增章节', 'Add chapter') : t('章节目录', 'Contents')}</strong>
          <small className="muted">{t(`共 ${chapters.length} 章`, chapters.length === 1 ? '1 chapter' : `${chapters.length} chapters`)}</small>
          <Button className="icon" aria-label={t('关闭目录', 'Close contents')} onClick={dismiss}><RiCloseLine /></Button>
        </header>
        {panel === 'insert' ? <form className="insertChapter" onSubmit={async e => {
          e.preventDefault()
          if (disabled || !title.trim()) return
          if (await save({ kind: 'insert', title: title.trim(), after_id: after || null })) {
            inserted(chapters)
            setOrderChanged(true)
            dismiss()
          } else setError(t('新增未完成，请检查章节标题与位置。', 'Could not insert. Check the chapter title and position.'))
        }}>
          <label>{t('章节标题', 'Chapter title')}
            <Input value={title} placeholder={t('新章标题', 'New chapter title')} aria-label={t('新章标题', 'New chapter title')}
              onChange={e => setTitle(e.target.value)} />
          </label>
          <label>{t('插入位置', 'Insert')}
            <Select aria-label={t('插入位置', 'Insert')} value={after} onChange={e => setAfter(e.target.value)}>
              <option value="">{t('目录开头', 'At the start')}</option>
              {chapters.map((chapter, i) => <option key={chapter.id} value={chapter.id}>
                {t(`${label(t, i + 1, chapter.title, chapter.body)} 之后`, `After ${label(t, i + 1, chapter.title, chapter.body)}`)}
              </option>)}
            </Select>
          </label>
          <div className="row">
            <Button type="button" onClick={() => setPanel('directory')}>{t('取消', 'Cancel')}</Button>
            <Button className="primary" disabled={disabled || !title.trim()}>{t('确认插入', 'Insert')}</Button>
          </div>
        </form> : <>
          <div className="scroll contentsRows">
            {chapters.map((chapter, index) => {
              const text = label(t, index + 1, chapter.title, chapter.body)
              const words = count(chapter.body)
              return <div className="contentsRow" key={chapter.id}>
                <Button disabled={disabled} className="contentsJump" title={text}
                  aria-current={chapter.id === current ? 'true' : undefined} onClick={() => switchTo(chapter.id)}>
                  <span className="cut">{text}</span>
                  {!guest && project && hasFlags(project.id, chapter.id) && <RiFlag2Line className="hasFlags" aria-label={t('有待改标记', 'Marked for revision')} />}
                  <small>{words ? words + t(' 字', ' chars') : t('待创作', 'Unwritten')}</small>
                </Button>
                {panel === 'order' && <>
                  <Button disabled={disabled || !index} title={t('上移', 'Move up')} aria-label={t('上移' + chapter.title, `Move “${chapter.title}” up`)}
                    onClick={() => move(index, -1)}><RiArrowUpLine /></Button>
                  <Button disabled={disabled || index === chapters.length - 1} title={t('下移', 'Move down')} aria-label={t('下移' + chapter.title, `Move “${chapter.title}” down`)}
                    onClick={() => move(index, 1)}><RiArrowDownLine /></Button>
                </>}
              </div>
            })}
            {panel === 'directory' && planned.length > 0 && <>
              <p className="chaptersHint small">{t('已确认的构思 · 尚未建章', 'Approved outline · chapters to add')}</p>
              {planned.map((item, index) => <div className="contentsRow" key={index}>
                <Button className="contentsJump" disabled={disabled} title={t('用「', 'Create chapter “') + item.title + t('」新建章节', '”')}
                  onClick={() => create(chapters.at(-1)?.id ?? '', item.title)}>
                  <span className="cut">{label(t, chapters.length + index + 1, item.title)}</span>
                  <small>{t('待创建', 'Not created')}</small><RiAddLine />
                </Button>
              </div>)}
            </>}
          </div>
          {draft.dirty && <small className="chaptersHint">{t('请先保存本章，再切换或整理章节。', 'Save this chapter before switching or reordering.')}</small>}
          {guest ? <footer>
            <small className="muted">{t('保存作品后可新增或管理章节', 'Save the story to add or manage chapters.')}</small>
            <Button className="accent" disabled={disabled} onClick={() => { dismiss(); guest.keep() }}>
              {guest.trial.full && !guest.trial.passage ? t('核对委托', 'Review delegation') : t('保存作品', 'Save story')}
            </Button>
          </footer> : <footer>
            <Button disabled={disabled} onClick={() => create(current)}><RiAddLine />{t('新增章节', 'Add chapter')}</Button>
            <Button disabled={disabled} className="accent" aria-pressed={panel === 'order'}
              onClick={() => setPanel(panel === 'order' ? 'directory' : 'order')}>
              {panel === 'order' ? t('完成管理', 'Done') : t('管理章节', 'Reorder')}
            </Button>
          </footer>}
        </>}
        {error && <small role="alert" className="chaptersHint">{error}</small>}
      </div>}
    </div>
    {orderChanged && numbered.length > 0 && <div className="reviewNotice small" role="status">
      {t('目录已更改，请核对章号约定', 'The order changed. Check your chapter decisions ')}{numbered.map(d => t('「', '“') + d.content + t('」', '”')).join(t('、', ', '))}{t('。约定原文保留，章序冲突会暂停相关写作。', '. Existing decisions are unchanged. Conflicts pause affected writing.')}
      <Button className="accent" onClick={() => setOrderChanged(false)}>{t('收起', 'Dismiss')}</Button>
    </div>}
  </>
}
