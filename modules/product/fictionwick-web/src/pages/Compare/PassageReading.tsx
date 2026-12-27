import { useLanguage } from '../../i18n'
import { useMemo } from 'react'
import type { Chapter, Span } from '../../types/workspace'
import { joinNote, sentences } from '../../components/Manuscript/passage'
import { RevisionReading } from './RevisionReading'

// Use the saved passage as the anchor. A conflict report can point to a
// different range in the candidate, so never use it to infer the replacement.
export function passageReading(source: string, target: string, span: Span) {
  const prefix = source.slice(0, span.start)
  const suffix = source.slice(span.end)
  if (source.slice(span.start, span.end) !== span.text || target.length < prefix.length + suffix.length ||
      !target.startsWith(prefix) || !target.endsWith(suffix)) return
  const text = target.slice(prefix.length, target.length - suffix.length)
  const parts = sentences(source)
  const start = parts.findLast(s => s.end <= span.start)?.start ?? 0
  const end = parts.find(s => s.start >= span.end)?.end ?? source.length
  const left = Array.from(source.slice(start, span.start))
  const right = Array.from(source.slice(span.end, end))
  return {
    before: (left.length > 120 ? '…' : '') + left.slice(-120).join(''),
    after: right.slice(0, 120).join('') + (right.length > 120 ? '…' : ''),
    original: span.text, text,
  }
}
export function PassageReading({ reading, chapters, after, span }: {
  chapters: Chapter[]; after: string; span: Span
  reading: NonNullable<ReturnType<typeof passageReading>>
}) {
  const { t } = useLanguage()
  const { before, after: suffix, original, text } = reading
  const warning = joinNote(before, original, text, suffix)
  const ranges = useMemo(() => [{ start: span.start, end: span.end, text }], [span.start, span.end, text])
  return <section className="passageReading" aria-label={t('上下文连读', 'Read in context')}>
    <RevisionReading chapters={chapters} chapterId={span.chapter_id} after={after} ranges={ranges}
      author={t('总监建议', 'Director’s suggestion')} notice={<>
        {text === original && <p className="revisionNote">{t('这次没有改动。可以退回后用「改成」指定新文字。', 'No changes. Return to chat and specify your replacement text.')}</p>}
        {!text && <p className="revisionNote">{t('已试删选段，请检查前后两句能否自然衔接。', 'Passage deleted in preview. Check how the surrounding sentences flow.')}</p>}
        {warning && <p className="joinNote" role="status">{warning}</p>}
      </>} />
  </section>
}
