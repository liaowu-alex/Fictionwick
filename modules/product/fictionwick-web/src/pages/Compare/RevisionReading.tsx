import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { chapterName } from '../../components/Chapters/chapterName'
import { RevisionInk, RevisionLegend } from '../../components/Manuscript/RevisionInk'
import { revisionParts } from '../../components/Manuscript/revisionDiff'
import type { Chapter } from '../../types/workspace'
import './passageReading.css'

type Mode = 'changes' | 'after' | 'before'

function RevisionModes({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  const { t } = useLanguage()
  const modes = { changes: t('修改痕迹', 'Changes'), after: t('改后全文', 'Revised'), before: t('原文', 'Original') }
  return <div role="group" aria-label={t('预览方式', 'Preview mode')} className="revisionModes">
    {(Object.keys(modes) as Mode[]).map(key => <Button key={key} type="button"
      aria-pressed={key === mode} onClick={() => onChange(key)}>{modes[key]}</Button>)}
  </div>
}

// Keep the visible chapter in place when annotations change the height of earlier chapters.
function bookmark(sheet: HTMLElement) {
  const scroll = sheet.closest<HTMLElement>('.scroll')
  if (!scroll || !scroll.scrollTop) return
  const line = scroll.getBoundingClientRect().top + scroll.clientHeight / 2
  const chapter = [...sheet.querySelectorAll<HTMLElement>('.revisionChapter')]
    .find(el => el.getBoundingClientRect().bottom >= line)
  if (!chapter) return
  const { top, height } = chapter.getBoundingClientRect()
  const fraction = Math.max(0, (line - top) / height)
  return () => {
    const rect = chapter.getBoundingClientRect()
    scroll.scrollTop += rect.top - top + (rect.height - height) * fraction
  }
}

function locate(sheet: HTMLElement | null, index: number, titleChanged: boolean) {
  const chapter = sheet?.querySelector<HTMLElement>('[data-current=true]')
  const scroll = sheet?.closest<HTMLElement>('.scroll')
  if (!chapter || !scroll) return
  const title = index === 1 && titleChanged
  const target = chapter.querySelector(title ? 'h2' : '.reading [data-change="' + (index - Number(titleChanged)) + '"]')
  if (!target) return
  const box = target.getClientRects()[0]
  if (!box) return
  const top = scroll.getBoundingClientRect().top
  const controls = sheet?.querySelector<HTMLElement>('.revisionTools')?.offsetHeight ?? 0
  scroll.scrollTop += box.top + box.height / 2 - top - (scroll.clientHeight + controls) / 2
}

export function RevisionReading({ chapters, chapterId, after, afterTitle, author, ranges, notice }: {
  chapters: readonly Chapter[]
  chapterId: string
  after: string
  afterTitle?: string
  author: string
  ranges?: { start: number; end: number; text: string }[]
  notice?: ReactNode
}) {
  const { t } = useLanguage()
  const [mode, setMode] = useState<Mode>('changes')
  const [current, setCurrent] = useState<number>()
  const sheet = useRef<HTMLElement>(null)
  const restore = useRef<(() => void) | undefined>(undefined)
  const source = chapters.find(ch => ch.id === chapterId)
  const before = source?.body ?? ''
  const parts = useMemo(() => revisionParts(before, after, ranges), [before, after, ranges])
  // A body-only revision must not look like a title edit in an old numbered chapter.
  const originalName = chapterName(source?.title ?? '', before)
  const nextName = afterTitle === undefined || afterTitle === source?.title
    ? originalName : chapterName(afterTitle, after)
  const titleChanged = nextName !== originalName
  const count = (parts.findLast(p => p.change)?.change ?? 0) + Number(titleChanged)
  const index = Math.min(current ?? 1, count)
  const marked = mode === 'changes'
  useLayoutEffect(() => {
    if (restore.current) {
      restore.current()
      restore.current = undefined
    }
  }, [mode])
  useLayoutEffect(() => {
    if (count) locate(sheet.current, 1, titleChanged)
  }, [chapterId, count, titleChanged])

  function jump(direction: number) {
    const next = (index - 1 + direction + count) % count + 1
    setCurrent(next)
    locate(sheet.current, next, titleChanged)
  }

  if (!source) return <p role="alert">{t('章节已变化，请返回正文重新核对。', 'The chapter changed. Check the manuscript again.')}</p>
  return <section ref={sheet} className="revisionReading" aria-label={t('修改预览', 'Preview changes')} data-mode={mode}>
    <div className="revisionTools">
      <div className="revisionControls">
        <RevisionModes mode={mode} onChange={next => {
          if (mode === next) return
          if (sheet.current) restore.current = bookmark(sheet.current)
          setMode(next)
        }} />
        {!marked && <small className="muted">{t('预览只读，返回正文后可编辑', 'Read-only preview. Edit in the manuscript.')}</small>}
        {marked && count > 0 && <div className="revisionJump">
          {count > 1 && <Button type="button" aria-label={t('上一处改动', 'Previous change')} title={t('上一处改动', 'Previous change')}
            onClick={() => jump(-1)}><Chevron direction="up" /></Button>}
          <Button type="button" title={t('定位当前改动', 'Locate current change')} onClick={() => jump(0)}>
            <span aria-live="polite">{count > 1 ? index + ' / ' + count : t('1 处改动', '1 change')}</span>
          </Button>
          {count > 1 && <Button type="button" aria-label={t('下一处改动', 'Next change')} title={t('下一处改动', 'Next change')}
            onClick={() => jump(1)}><Chevron /></Button>}
        </div>}
      </div>
      {marked && count > 0 && <RevisionLegend author={author} />}
    </div>
    {chapters.map((chapter, i) => {
      const active = chapter.id === chapterId
      const edited = active && mode !== 'before'
      return <article key={chapter.id} data-current={active} className="revisionChapter">
        {active && marked && notice}
        <h2 data-active={active && marked && titleChanged && current === 1}>
          {t('第', 'Chapter')} {i + 1} {t('章 ·', ' ·')} {active && marked && titleChanged
            ? <RevisionInk before={originalName} after={nextName} />
            : edited ? nextName : chapterName(chapter.title, chapter.body)}
        </h2>
        <p className="reading">{active && marked
          ? <RevisionInk before={before} after={after} parts={parts}
            activeChange={current ? current - Number(titleChanged) : undefined} />
          : edited ? after : chapter.body}</p>
      </article>
    })}
  </section>
}
