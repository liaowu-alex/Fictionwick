import { GhostTextarea } from './GhostTextarea'
import { polishInstruction } from '../../stores/inspirations'
import { useLanguage } from '../../i18n'
import { prompts, questions, usePassageCopy } from './PassageCopy'
import { Chevron } from '../../boardui/Chevron'
import { Button, Input } from '../../boardui'
import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { RiAddLine, RiArrowUpLine, RiChat3Line, RiCloseLine, RiQuillPenLine } from '@remixicon/react'
import { InspirationAttachments, withInspirations } from '../Inspiration/Inspiration'
import { useWorkspace } from '../../stores/workspace'
import type { TrialPassage } from '../../stores/entrance'
import { usePassageContext } from '../Grant/EditGrant'
import type { Span, Project } from '../../types/workspace'
import { count } from '../../utils/text'
import './passageComposer.css'

export type Quotation = {
  original: Span
  span: Span
  mode: 'edit' | 'discuss'
  previous?: string
  suggestion?: string
  trial?: Pick<TrialPassage, 'instruction' | 'context' | 'draftOnly'> & { valid: boolean }
}

export function PassageComposer({ project, quote, blocked, change, close, submitted }: {
  project: Project; quote: Quotation; blocked: boolean
  change: (value: Quotation) => void; close: () => void
  submitted: (selection: Quotation, job: string) => void
}) {
  const { t } = useLanguage()
  const copy = usePassageCopy()
  const { run, busy, guest, inspirations } = useWorkspace()
  const { original, span, mode } = quote
  const discuss = mode === 'discuss'
  const follow = !!quote.previous && !discuss
  const [localText, setText] = useState(quote.trial?.instruction ?? '')
  const text = guest?.trial.passage?.instruction ?? localText
  const incoming = useRef(!guest && !!quote.trial?.valid && !quote.trial.draftOnly)
  const [savedReference, allow] = useState(quote.trial?.context)
  const reference = guest ? guest.trial.passage?.context : savedReference
  const [open, show] = useState(false)
  const [error, fail] = useState(false)
  const [composing, compose] = useState(false)
  const ended = useRef(-Infinity)
  const field = useRef<HTMLTextAreaElement>(null)
  const { index, before, after, above, below, left, right, useLeft, useRight, canRead, context: available, stale } =
    usePassageContext(project, span, true, !discuss)
  // Only the exact reference range approved before sign-in may travel with this edit.
  const context = reference && available && reference.start === available.start && reference.end === available.end
    ? reference : undefined
  const expanded = original.start !== span.start || original.end !== span.end
  const scope = expanded ? t('已扩大范围', 'Expanded') : t('只改高亮处', 'Highlight only')
  const mismatch = quote.trial?.valid === false || (!!reference && !context)
  const waiting = blocked || stale || mismatch || busy || composing
  const label = discuss ? t('发送讨论', 'Send question') : t('确认改写并复核', 'Confirm rewrite and review')
  const resume = useEffectEvent(() => {
    if (waiting) return
    // Retire the permission before the first await, including on failed requests.
    // The mounted field retains the instruction for an explicit retry.
    change({ ...quote, trial: undefined })
    void send()
  })
  const guestSelection = guest ? original : undefined
  useLayoutEffect(() => {
    if (incoming.current) {
      incoming.current = false
      resume()
    } else field.current?.focus({ preventScroll: true })
  }, [guestSelection])
  function passage({ start, end, text }: Span, instruction: string, context?: TrialPassage['context']): TrialPassage {
    return { mode, start, end, text, instruction, context, body: project.revision.chapters[index].body }
  }
  function reset(next: Span) {
    change({ ...quote, span: next, trial: undefined })
    if (guest) guest.setPassage(passage(next, text))
    else allow(undefined)
  }
  function update(next: string) {
    if (!guest) return setText(next)
    if (next.length > 1200) return guest.warn(t('加上这句会超过 1200 字。请先缩短要求。', 'This would exceed 1,200 characters. Shorten your instructions first.'))
    if (!stale && !mismatch) guest.setPassage(passage(span, next, context))
  }
  function prompt(line: string) {
    update(copy.appendPrompt(text, line))
    field.current?.focus()
  }
  async function send() {
    if (waiting) return
    fail(false)
    if (guest) return guest.sendPassage(passage(span, text, context))
    const onReceipt = (job: string) => {
      inspirations.clear(inspirations.references)
      submitted(quote, job)
    }
    if (discuss) {
      const input = '讨论选段 · 第 ' + (index + 1) + ' 章\n「' + span.text + '」\n' +
        (quote.suggestion ? '建议写法「' + quote.suggestion + '」\n' : '') +
        (text.trim() || '这段话哪里可以写得更好？')
      if (!await run('chat', { quote: withInspirations(input, inspirations.references), onReceipt })) fail(true)
      return
    }
    const previous = project.candidates.findLast(c => c.base_id === span.revision_id &&
      c.span?.chapter_id === span.chapter_id && c.span.start === span.start && c.span.end === span.end)
    const instruction = text.trim() || (quote.previous ? '换一种写法' : polishInstruction(inspirations.references))
    if (!await run({ span, instruction: withInspirations(instruction, inspirations.references), read_context: context, redo_of: previous?.job_id }, { onReceipt })) fail(true)
  }
  return <div className="composer quoteComposer">
    <section className="box editGrant" aria-label={discuss ? t('讨论选段', 'Discuss passage') : t('改写选段', 'Rewrite passage')}
      onKeyDown={e => {
        if (e.key === 'Escape' && !e.nativeEvent.isComposing && !busy) {
          e.stopPropagation()
          if (open) show(false)
          else close()
        }
      }}>
      <header>
        {discuss ? <RiChat3Line /> : <RiQuillPenLine />}
        <strong>{discuss ? t('讨论选段', 'Discuss passage') : follow ? t('继续修改', 'Revise again') : t('改写选段', 'Rewrite passage')}</strong>
        <span>{t('第 ' + (index + 1) + ' 章 · ' + count(span.text) + ' 字', 'Ch. ' + (index + 1) + ' · ' + count(span.text) + ' chars')}</span>
        <Button className="icon" disabled={busy} title={t('取消引用', 'Remove quote')} aria-label={t('取消引用', 'Remove quote')} onClick={close}><RiCloseLine /></Button>
      </header>
      <blockquote className="scroll" aria-label={t('引用原文', 'Quoted text')}>
        {open && above && <span className="asideParagraph" data-reference={!!context && useLeft}>{above}</span>}
        {open && before}<mark>{span.text}</mark>{open && after}
        {open && below && <span className="asideParagraph" data-reference={!!context && useRight}>{below}</span>}
        {quote.suggestion && <span className="asideParagraph">{t('改后　', 'Revision · ')}{quote.suggestion}</span>}
      </blockquote>
      {!discuss && open && <div className="quoteScope">
        <div className="scopeOptions">
          <span>{t('一起改', 'Also edit')}</span>
          {[left,right].map(part => part && <Button key={part.label} disabled={waiting}
            onClick={() => reset(part.span)}><RiAddLine />{copy.label(part.label)}{part.paragraph && t(' · 跨段', ' · Across paragraphs')}</Button>)}
          {expanded && <Button disabled={waiting} onClick={() => reset(original)}>{t('恢复原选区', 'Restore selection')}</Button>}
        </div>
        {canRead && <label className="contextConsent">
          <Input type="checkbox" checked={!!context} disabled={waiting} onChange={e => {
            const next = e.target.checked ? available : undefined
            if (guest) guest.setPassage(passage(span, text, next))
            else allow(next)
          }} />
          {copy.contextLabel(!!useLeft, !!useRight)}
        </label>}
        <small>{copy.contextNote(!!context)}</small>
      </div>}
      <InspirationAttachments picker disabled={waiting} />
      <GhostTextarea ref={field} aria-label={discuss ? t('选段问题', 'Question about the selection') : t('改写要求', 'Rewrite instructions')} rows={2} readOnly={busy}
        placeholder={discuss ? t('觉得哪里不对？也可以直接问总监。', 'What feels off? Ask the director…') : follow ? t('再改哪里？留空换一种写法。', 'What else should change? Leave blank for another take.') : t('留空润色，或试试 改成「屋檐下还在滴水。」', 'Leave blank to polish, or try “Water still dripped from the eaves.”')}
        value={text} maxLength={guest ? 1200 : undefined} onChange={e => update(e.target.value)}
        onCompositionStart={() => compose(true)} onCompositionEnd={() => { compose(false); ended.current = performance.now() }}
        onKeyDown={e => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.shiftKey) return
          e.preventDefault()
          if (performance.now() - ended.current >= 500) void send()
        }} />
      <div className="quotePrompts">{(discuss ? questions : prompts).map(item =>
        <Button key={item} disabled={busy} aria-pressed={copy.isPrompt(text, item)} onClick={() => prompt(item)}>{copy.label(item)}</Button>)}</div>
      <footer>
        {discuss ? <span>{t('仅讨论，不改正文', 'Discuss only')}</span> : <Button disabled={busy} aria-expanded={open} className="scopeToggle"
          onClick={() => show(!open)}>{scope}{/[\r\n]/.test(span.text) && t(' · 跨段', ' · Across paragraphs')} <Chevron direction={open ? 'up' : 'down'} /></Button>}
        <small>{context && t('已加参考 · ', 'Context added · ')}{guest ? guest.signed ? t('保存作品并发送', 'Save and send') : t('登录后保存并发送', 'Sign in to save and send') : t('本机演示 ¥0', 'Local demo ¥0')}</small>
        <Button className="primary send" title={label} aria-label={label} aria-busy={busy} disabled={waiting}
          onClick={() => void send()}><RiArrowUpLine /></Button>
      </footer>
      {(mismatch || stale || blocked || error) && <p role="alert">{mismatch
        ? t('选段或参考范围与首章不符，未发送。请核对正文并重新选择。', 'The selection or context differs from chapter one. Nothing was sent. Check the text and select again.')
        : stale || blocked ? t('底稿有变化，保存后请重新选择。', 'The draft changed. Save and select again.')
        : discuss ? t('没能提交，请检查工作台提示，问题已保留。', 'Could not send. Check the workspace notice. Your question is saved.')
        : t('没能提交，请检查工作台提示，改写要求已保留。', 'Could not send. Check the workspace notice. Your instructions are saved.')}</p>}
    </section>
  </div>
}
