import { useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type RefObject } from 'react'
import { RiArrowUpLine, RiFileTextLine } from '@remixicon/react'
import { Button, Input, Textarea } from '../../boardui'
import type { Draft } from '../../hooks/useDraft'
import { editedChapters } from '../../hooks/chapterEdits'
import { useLanguage } from '../../i18n'
import { useWorkspace } from '../../stores/workspace'
import type { Chapter, Project } from '../../types/workspace'
import { count, lengthOf } from '../../utils/text'
import { ReadingSize } from '../Outcomes/ReadingSize'
import { usePendingEdits } from '../Manuscript/PendingEdits'
import { chapterName } from './chapterName'

type Size = ComponentProps<typeof ReadingSize>

export function WholeTitle({ item, number, savedBody, readOnly, change }: {
  item: Chapter; number: number; savedBody: string; readOnly: boolean; change: Draft['change']
}) {
  const { t } = useLanguage()
  const [editing, setEditing] = useState(false)
  const title = editing || !item.title ? item.title : chapterName(item.title, savedBody)
  return <h2><Input className="chapterTitle" aria-label={t(`第 ${number} 章标题`, `Chapter ${number} title`)}
    placeholder={t('章节标题', 'Chapter title')} title={title} value={title} readOnly={readOnly}
    onBlur={() => setEditing(false)} onChange={event => {
      setEditing(true)
      change({ ...item, title: event.currentTarget.value })
    }} /></h2>
}

function WholeChapter({ item, number, size, readOnly, draft, project, guest }: {
  item: Chapter; number: number; size: Size['size']; readOnly: boolean; draft: Draft; project: Project; guest: boolean
}) {
  const marks = usePendingEdits(project.id, project.revision.id, item, guest, draft, number)
  return <FullTextField item={item} number={number} size={size} readOnly={readOnly || marks.checking}
    change={(value, cursor) => {
      marks.typing(value, cursor)
      draft.change({ ...item, body: value })
    }} />
}

export function FullTextField({ item, number, size, readOnly, change, fieldRef, select }: {
  fieldRef?: RefObject<HTMLTextAreaElement | null>; select?: (area: HTMLTextAreaElement) => void
  item: Chapter; number: number; size: Size['size']; readOnly: boolean
  change: (body: string, cursor: number) => void
}) {
  const { t } = useLanguage()
  const local = useRef<HTMLTextAreaElement>(null)
  const editor = fieldRef ?? local
  // Older browsers lack field-sizing:content. Keep a single scroll surface
  // even when the reader changes the font size or drags a column divider.
  useLayoutEffect(() => {
    const field = editor.current
    if (!field || CSS.supports('field-sizing', 'content')) return
    const book = field.closest('.wholeStory,.fullReading')
    let width = 0
    function fit() {
      if (!field) return
      width = field.clientWidth
      const top = book?.scrollTop
      field.style.height = 'auto'
      field.style.height = field.scrollHeight + 'px'
      if (book && top !== undefined) book.scrollTop = top
    }
    fit()
    const observer = new ResizeObserver(() => {
      if (width !== field.clientWidth) fit()
    })
    observer.observe(field)
    document.fonts.addEventListener('loadingdone', fit)
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', fit)
    }
  }, [editor, item.body, size])
  return <Textarea ref={editor} className="reading" value={item.body} rows={1} spellCheck={false}
    onSelect={event => select?.(event.currentTarget)} onMouseUp={event => select?.(event.currentTarget)}
    aria-label={t(`第 ${number} 章正文`, `Chapter ${number} text`)}
    placeholder={t('写下这一章…', 'Start this chapter…')} readOnly={readOnly}
    onChange={event => change(event.currentTarget.value, event.currentTarget.selectionStart)} />
}

export function ReadAll({ project, draft, close, size, setSize }: Size & {
  project: Project; draft: Draft; close: (id?: string) => void
}) {
  const { t } = useLanguage()
  const { guest, busy } = useWorkspace()
  const pages = useRef<HTMLElement>(null)
  const chapter = draft.chapter.id
  const locked = busy || draft.receiving || draft.conflict || draft.saving || project.readonly
  const chapters = editedChapters(project.revision.chapters, draft.edits)
  // Scroll only on entry. Selecting or acknowledging another chapter must
  // not pull the reader away from the caret or reset their reading position.
  useLayoutEffect(() => {
    const book = pages.current
    book?.focus({ preventScroll: true })
    book?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'start' })
  }, [])
  function submit() {
    if (locked) return
    if (guest) guest.keep()
    else if (draft.dirty) void draft.submit()
  }
  function shortcut(event: KeyboardEvent<HTMLElement>) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey ||
      event.nativeEvent.isComposing || event.key.toLowerCase() !== 's') return
    event.preventDefault()
    submit()
  }
  return <>
    <div className="pageTools wholeTools" onKeyDown={shortcut}>
      <Button onClick={() => close()}>{t('返回正文', 'Back to draft')}</Button>
      <span aria-current="page">{t('全文', 'Full text')}</span>
      <small className="wholeHint">{project.readonly ? t('只读', 'Read only')
        : !locked && !draft.dirty ? t('可直接编辑', 'Edit in place') : null}</small>
      {guest ? <Button className="accent wholeSave" onClick={submit} disabled={locked || !draft.chapter.body.trim()}>
        {guest.trial.full && !guest.trial.passage ? t('核对委托', 'Review brief') : t('保存作品', 'Save story')}
      </Button> : (draft.dirty || draft.saving) && <Button className="accent wholeSave"
        title={t('按 ⌘ S 或 Ctrl S 保存所有修改过的章节', 'Press ⌘ S or Ctrl S to save all edited chapters')}
        disabled={locked} onClick={submit}>
        {draft.saving ? t('保存中…', 'Saving…') : draft.failed ? t('重试保存', 'Retry save') : t('保存全文', 'Save all')}
      </Button>}
      <ReadingSize size={size} setSize={setSize} />
    </div>
    {draft.markNotice && <p className="small wholeWarning" role="status">{draft.markNotice}</p>}
    {(draft.conflict || draft.failed || draft.unavailable) && <p className="small warning wholeWarning" role="alert">
      {draft.conflict ? t('底稿有变化，修改已保留。请返回正文逐章核对。', 'The saved draft changed. Return to the draft to compare your edits.')
        : draft.failed && t('未能保存全部修改，未保存的章节仍在这里，可以重试。', 'Some chapters could not be saved. Their edits are still here. Retry to save them.')}
      {draft.unavailable && t('本机暂存不可用，关闭前请保存或复制文字。', 'Local storage is unavailable. Save or copy your text before closing.')}
    </p>}
    <section className="scroll wholeStory" ref={pages} aria-label={t('连续阅读正文', 'Read the whole story')}
      onKeyDown={shortcut} tabIndex={-1}>
      {chapters.map((item, index) => {
        const blocked = draft.dirty && item.id !== chapter
        return <article key={item.id} aria-current={item.id === chapter ? 'true' : undefined}>
          <header>
            <span className="chapterOrdinal">{t(`第 ${index + 1} 章`, `Chapter ${index + 1}`)}</span>
            <span>{count(item.body)} {t('字', 'chars')}</span>
            {guest ? <span>{t('本页暂存', 'This tab only')}</span> :
              item !== project.revision.chapters[index] && <span className="warning">{t('未保存', 'Unsaved')}</span>}
            <Button onClick={() => close(item.id)} disabled={blocked || draft.saving}
              title={blocked ? t('保存修改后可切换到单章', 'Save edits before switching chapters') : undefined}>
              <RiFileTextLine />{item.id === chapter ? t('返回本章', 'Back to chapter') : t('单章查看', 'Chapter view')}
            </Button>
          </header>
          <WholeTitle item={item} number={index + 1} savedBody={project.revision.chapters[index].body} readOnly={locked} change={draft.change} />
          <WholeChapter item={item} number={index + 1} size={size} readOnly={locked} draft={draft} project={project} guest={!!guest} />
        </article>
      })}
      <Button className="wholeStart" onClick={() => pages.current?.scrollTo({ top: 0 })}>
        <RiArrowUpLine />{t('回到开头 · 全文', 'Back to top · ')} {lengthOf(chapters)} {t('字', 'chars')}
      </Button>
    </section>
  </>
}
