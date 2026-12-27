import { useLanguage } from '../../i18n'
import { Button, Input, Textarea } from '../../boardui'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { RiAddLine, RiArrowGoBackLine } from '@remixicon/react'
import { useWorkspace } from '../../stores/workspace'
import type { Project, Span } from '../../types/workspace'
import { count, segmentContext } from '../../utils/text'
import { PassageDialog } from '../Manuscript/PassageDialog'
import { usePassageCopy } from '../Conversation/PassageCopy'
import { adjacent, sentences } from '../Manuscript/passage'

const prompts = [
  ['顺接上下文', 'Match context', '保留原意，顺着上下文的语气自然衔接。'],
  ['更简练', 'More concise', '删去重复和多余的修饰，保留原意，让上下文自然衔接。'],
  ['更克制', 'More subtle', '用更克制的语气，保留原意，顺着上下文自然衔接。'],
]

export function usePassageContext(project: Project, span: Span, reference: boolean, allowReference = true) {
  const { revision } = project
  const index = revision.chapters.findIndex(c => c.id === span.chapter_id)
  const body = revision.chapters[index]?.body ?? ''
  const stale = revision.id !== span.revision_id || body.slice(span.start, span.end) !== span.text
  const parts = useMemo(() => sentences(body), [body])
  const { left, right } = adjacent(body, parts, span)
  const { before, after } = segmentContext(body, span.start, span.end)
  // Reference is separate from permission to replace text. Any range change resets it.
  const above = left?.paragraph ? body.slice(left.span.start, span.start).trimEnd() : ''
  const below = right?.paragraph ? body.slice(span.end, right.span.end).trimStart() : ''
  const useLeft = !!above && !before.trim() && left && span.start - left.span.start <= 240
  const useRight = !!below && !after.trim() && right && right.span.end - span.end <= 240
  const canRead = allowReference && !stale && (useLeft || useRight)
  const context = reference && canRead ? {
    start: useLeft ? left.span.start : span.start,
    end: useRight ? right.span.end : span.end,
  } : undefined
  return { index, before, after, left, right, above, below, useLeft, useRight, canRead, context, stale }
}

export function EditGrant({ project, span: original, close, issue, submitted }: {
  project: Project; span: Span; close: () => void; issue?: { id: string; proposal: string }; submitted?: () => void
}) {
  const { t } = useLanguage()
  const copy = usePassageCopy()
  const { run, busy } = useWorkspace()
  const [span, setSpan] = useState(original)
  const [instruction, setInstruction] = useState(issue?.proposal ?? '')
  const [error, fail] = useState(false)
  const [reference, setReference] = useState(false)
  function changeSpan(next: Span) {
    setReference(false)
    setSpan(next)
  }
  const { index, before, after, left, right, above, below, useLeft, useRight, canRead, context, stale } =
    usePassageContext(project, span, reference, !issue)
  const expanded = span.start !== original.start || span.end !== original.end
  const cross = /[\r\n]/.test(span.text)
  const previous = project.candidates.findLast(c =>
    c.status === 'rejected' && c.base_id === span.revision_id &&
    c.span?.chapter_id === span.chapter_id && c.span.start === span.start && c.span.end === span.end)
  const blocked = busy || stale || !instruction.trim()
  const mark = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const anchor = mark.current
    if (anchor && anchor.parentElement) {
      const box = anchor.parentElement
      box.scrollTop = Math.max(0, anchor.offsetTop - box.clientHeight / 3)
    }
  }, [span])

  return <PassageDialog title={t('改写选段', 'Rewrite passage')} caption={t(`第 ${index + 1} 章`, `Chapter ${index + 1}`)} busy={busy} close={close}>
    <form className="editGrant" onSubmit={async event => {
      event.preventDefault()
      if (blocked) return
      if (await run({ span, instruction, read_context: context, issue_id: issue?.id, redo_of: previous?.job_id })) {
        close()
        submitted?.()
      } else fail(true)
    }}>
      <div className="passageSummary" aria-live="polite">
        <span>{expanded ? t('已扩大范围', 'Extended selection') : t('已选中', 'Selected')} · {count(span.text)} {t('字', 'characters')}{cross && t(' · 跨段', ' · Multiple paragraphs')}</span>
        {!expanded && <small>{t('高亮外的文字保持原样', 'Only the highlighted text will change')}</small>}
        {expanded && <Button type="button" disabled={busy} onClick={() => changeSpan(original)}>
          <RiArrowGoBackLine />{t('恢复原选区', 'Restore selection')}
        </Button>}
      </div>
      <blockquote className="reading scroll" tabIndex={0}>
        {!stale && above && <span className="asideParagraph" data-reference={!!context && useLeft}>{above}</span>}
        {!stale && before}<mark ref={mark}>{span.text}</mark>{!stale && after}
        {!stale && below && <span className="asideParagraph" data-reference={!!context && useRight}>{below}</span>}
      </blockquote>
      {!issue && !stale && (left || right) && <div className="scopeOptions">
        <span>{t('一起改', 'Include')}</span>
        {[left, right].map(option => option && <Button key={option.label} type="button" disabled={busy}
          onClick={() => changeSpan(option.span)}><RiAddLine />{copy.label(option.label)}{option.paragraph && t(' · 跨段', ' · Multiple paragraphs')}</Button>)}
      </div>}
      {canRead && <label className="contextConsent">
        <Input type="checkbox" checked={reference} disabled={busy} onChange={e => setReference(e.target.checked)} />
        {t(`让编辑参考${useLeft && useRight ? '上下两句' : useLeft ? '上一句' : '下一句'}，只改高亮处`,
          copy.contextLabel(!!useLeft, !!useRight))}
      </label>}
      <p className="scopeNote">{issue && t('按审稿意见的原选区改写。', 'Rewrite the original selection flagged for review. ')}
        {cross && t('高亮中的段间换行也会参与改写。', 'The edit includes paragraph breaks in the highlight. ')}
        {(above || below) && (context ? t('标为「参考」的邻句只读。', 'Neighboring sentences marked “Context” are read-only. ') : t('邻段仅供你预览。', 'Adjacent paragraphs are for your preview only. '))}
        {(before || after) && t('同段灰字只作参考。', 'Gray text in this paragraph is for context only. ')}{t('复核时会参考事实和作者约定。', 'Review checks established facts and author decisions.')}</p>
      <label className="instruction">{t('改写要求', 'Rewrite instructions')}
        <Textarea data-initial aria-label={t('改写要求', 'Rewrite instructions')} rows={2} placeholder={t('试试输入 改成「他停在门外。」', 'Try “Change to: He stopped at the door.”')}
          value={instruction} readOnly={busy} onChange={e => setInstruction(e.target.value)} />
      </label>
      {!issue && <div className="scopeOptions prompts">
        {prompts.map(([label, english, prompt]) => <Button key={label} type="button"
          aria-pressed={instruction === prompt} disabled={busy}
          onClick={() => setInstruction(prompt)}>{t(label, english)}</Button>)}
      </div>}
      {stale ? <p role="alert">{t('底稿已变化，请按现稿重新选择。', 'The manuscript changed. Select the passage again.')}</p> :
        error && <p role="alert">{t('未能确认任务，请关闭窗口查看工作台提示。', 'Task unconfirmed. Close this window to check the workspace message.')}</p>}
      <p className="scopeNote">{t('本机演示 ¥0，不外发。可试替换、删除和简单精简。采纳前保留原文。关页继续，可暂停或结束。', 'Local demo · ¥0. Nothing is sent externally. Try replacing, deleting or shortening text. The original is kept until you accept. Work continues after closing the page. You can pause or stop it.')}</p>
      <div className="passageButtons">
        <Button type="button" disabled={busy} onClick={close}>{t('取消', 'Cancel')}</Button>
        <Button className="primary" disabled={blocked}>{t('确认改写并复核', 'Rewrite and review')}</Button>
      </div>
    </form>
  </PassageDialog>
}
