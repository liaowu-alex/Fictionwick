import { ArchiveFiles } from './ArchiveFiles'
import { GhostTextarea } from './GhostTextarea'
import { useLanguage } from '../../i18n'
import { RiChat3Line, RiEdit2Line, RiFlag2Line, RiPauseLine } from '@remixicon/react'
import { passageState } from './planPassages'
import { Button, NumberPin, Input } from '../../boardui'
import { prompts, questions, passageWarning, usePassageCopy } from './PassageCopy'
import { Chevron } from '../../boardui/Chevron'
import { type Ref, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { RiAddLine, RiArrowUpLine, RiAttachment2, RiCloseLine, RiFocus3Line, RiListOrdered2 } from '@remixicon/react'
import { count as wordCount } from '../../utils/text'
import type { Draft } from '../../hooks/useDraft'
import type { Project, Span } from '../../types/workspace'
import { numberedText, readNumberedNotes, targetAtCaret, type NoteTarget } from './numberedNotes'
import { chapterName } from '../Chapters/chapterName'
import { usePassageContext } from '../Grant/EditGrant'
import { intersect } from '../Manuscript/replacements'
import type { useEditGroup } from '../Manuscript/useEditGroup'
import './passageComposer.css'
import './passageQueue.css'

import { useInspirations } from '../Inspiration/Inspiration'
import { PassageAttachments, AttachedList } from '../Inspiration/PassageAttachments'
import { AttachmentPreview } from './AttachmentPreview'

export type QueueGroup = Pick<ReturnType<typeof useEditGroup>, 'fields' | 'common' | 'setCommon' | 'items' | 'validRows' | 'working' |
  'count' | 'blocked' | 'shared' | 'sharedError' | 'writeNotes' | 'writeShared' | 'change' | 'notice' | 'send'> & {
    attachments?: {
      project: string
      ids: (row?: string) => string[] | undefined
      add: (files: File[], row?: string) => void
      remove: (id: string, row?: string) => void
    }
  }
type Group = QueueGroup
type Item = Group['validRows'][number]
export type QueueControl = { expand: (id: string) => void }
type QueueProps = {
  control: Ref<QueueControl>; highlight: (id?: string) => void; reveal: (id: string, showPaper?: boolean) => void
  group: Group; project: Project; draft?: Pick<Draft, 'chapter' | 'saved' | 'dirty' | 'copies' | 'conflict'>; guest: boolean; focusId?: string
  close: () => void; locate: (id: string) => void; remove: (id: string) => void
}

function expanded(item: Item) {
  return item.start !== item.original.start || item.end !== item.original.end
}

function Scope({ project, group, item }: Pick<QueueProps, 'project' | 'group'> & { item: Item }) {
  const { t } = useLanguage()
  const copy = usePassageCopy()
  const span = { ...item.original, start: item.start, end: item.end, text: item.text }
  const { before, after, above, below, left, right, useLeft, useRight, canRead, context, stale } =
    usePassageContext(project, span, true)
  const mark = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const anchor = mark.current
    if (anchor?.parentElement) {
      const box = anchor.parentElement
      box.scrollTop = Math.max(0, anchor.offsetTop - box.clientHeight / 3)
    }
  }, [item.start, item.end])

  const reset = (next: Span) => group.change(item.id, { span: next, context: undefined })
  const consent = !!context && item.context?.start === context.start && item.context.end === context.end
  return <>
    <blockquote className="scroll expandedQuote" aria-label={t('引用原文', 'Quoted text')}>
      {above && <span className="asideParagraph" data-reference={consent && useLeft}>{above}</span>}
      {before}<mark ref={mark}>{item.text}</mark>{after}
      {below && <span className="asideParagraph" data-reference={consent && useRight}>{below}</span>}
    </blockquote>
    <div className="quoteScope">
      {(left || right || expanded(item)) && <div className="scopeOptions">
        <span>{t('一起改', 'Also edit')}</span>
        {[left, right].map(part => {
          if (!part) return null
          const overlap = group.validRows.some(other => other.id !== item.id && other.original.chapter_id === item.original.chapter_id && intersect(part.span, other))
          return <Button key={part.label} disabled={group.working || stale || overlap}
            title={overlap ? t('这一句已有其他标记', 'This sentence already has a marker.') : undefined} onClick={() => reset(part.span)}>
            <RiAddLine />{copy.label(part.label)}{part.paragraph && t(' · 跨段', ' · Across paragraphs')}
          </Button>
        })}
        {expanded(item) && <Button disabled={group.working} onClick={() => reset(item.original)}>{t('恢复原选区', 'Restore selection')}</Button>}
      </div>}
      {canRead && <label className="contextConsent">
        <Input type="checkbox" checked={consent} disabled={group.working}
          onChange={e => group.change(item.id, { context: e.target.checked ? context : undefined })} />
        {copy.contextLabel(!!useLeft, !!useRight)}
      </label>}
      <small>{copy.contextNote(consent)}</small>
    </div>
  </>
}

type Numbered = { targets: NoteTarget[]; text: string; current?: string }

function RowEditor({ group, project, item, single, number, finish, locate, remove, compose, enter }: {
  item: Item; single: boolean; number: number; finish: () => void
  compose: (value: boolean) => void
  enter: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void
} & Pick<QueueProps, 'group' | 'project' | 'locate' | 'remove'>) {
  const { t } = useLanguage()
  const copy = usePassageCopy()
  const { id, instruction } = item
  const { working } = group
  const skip = !!group.fields[id]?.skip
  const together = !!group.shared?.text
  const discuss = !item.automatic && item.mode === 'discuss'
  const [scopeOpen, showScope] = useState(false)
  const scope = scopeOpen && !skip && !discuss
  const field = useRef<HTMLTextAreaElement>(null)
  const scopeLabel = expanded(item) ? t('已扩大范围', 'Expanded') : item.context ? t('已加参考', 'Context added') : t('只改高亮处', 'Highlight only')
  const inputLabel = single ? item.automatic ? t('选段意见', 'Selection feedback') : discuss ? t('选段问题', 'Question about the selection') : t('改写要求', 'Rewrite instructions')
    : t('第 ' + number + ' 处' + (discuss ? t('选段问题', 'Question about the selection') : '修改意见'), (discuss ? 'Question for ' : 'Feedback on ') + 'selection ' + number)
  function mode(next: Item['mode']) {
    if (!item.automatic && item.mode === next) return
    showScope(false)
    group.change(id, { mode: next, context: undefined })
  }
  return <div className="queueDetail scroll" data-pin={id} data-mode={passageState(item, group).mode} data-skip={skip}>
    <div className="queueTools">
      <div className="queueMode" role="group" aria-label={t('第 ' + number + ' 处处理方式', 'Action for selection ' + number)}>
        <Button className="queueEdit" disabled={working || skip} aria-pressed={!item.automatic && !discuss}
          onClick={() => mode('edit')}>{t('改写', 'Edit')}</Button>
        <Button className="queueDiscuss" disabled={working || skip} aria-pressed={discuss}
          onClick={() => mode('discuss')}>{t('讨论', 'Discuss')}</Button>
      </div>
      {!skip && !discuss && !item.automatic && <Button disabled={working} aria-expanded={scope} className="scopeToggle"
        title={scopeLabel} aria-label={scopeLabel + t('，调整范围', ', adjust scope')} onClick={() => showScope(!scope)}>
        <span>{scopeLabel}{/[\r\n]/.test(item.text) && t(' · 跨段', ' · Across paragraphs')}</span>
        <span className="scopeShort">{expanded(item) ? t('已扩大', 'More') : item.context ? t('已参考', 'Context') : t('范围', 'Scope')}</span>
        <Chevron />
      </Button>}
      <Button className="icon locateQuote" title={t('定位到正文', 'Find in manuscript')} aria-label={t('定位第 ' + number + ' 处', 'Locate selection ' + number)}
        onClick={() => locate(id)}><RiFocus3Line /></Button>
      <Button className="icon removeQuote" title={t('取消引用', 'Remove quote')} aria-label={single ? t('取消引用', 'Remove quote') : t('移除第 ' + number + ' 处', 'Remove selection ' + number)}
        disabled={working} onClick={() => remove(id)}><RiCloseLine /></Button>
      <Button className="queueDone" disabled={working} onClick={finish}>{t('完成', 'Done')}</Button>
    </div>
    <PassageAttachments label={t('仅第 ' + number + ' 处', 'Only #' + number)} items={item.own ?? []}
      change={own => group.change(id, { own })} disabled={working || skip}
      addFiles={group.attachments && (files => group.attachments?.add(files, id))} />
    {group.attachments && <ArchiveFiles project={project.id} ids={group.attachments.ids(id)}
      remove={key => group.attachments?.remove(key, id)} />}
    {scope ? <Scope project={project} group={group} item={item} /> :
      <blockquote className="scroll" aria-label={t('引用原文', 'Quoted text')}><mark>{item.text}</mark></blockquote>}
    {!together && <GhostTextarea ref={field} aria-label={inputLabel} rows={2} maxLength={1200} value={instruction} disabled={skip}
      readOnly={working} onChange={e => group.change(id, { note: e.target.value })}
      placeholder={skip ? t('本次暂缓，勾选后可继续填写', 'Check this item to edit your note.') : item.automatic ? t('说说你的想法，或直接选择改写、讨论。留空暂不发送。', 'Add a note or choose Edit or Discuss. Leave blank to skip.') : discuss ? t('想问总监什么？', 'What would you like to ask?') : t('希望怎么改？留空由总监润色', 'How should this change? Leave blank to polish.')}
      onCompositionStart={() => compose(true)} onCompositionEnd={() => compose(false)}
      onKeyDown={e => {
        if (scope && e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.stopPropagation()
          showScope(false)
        } else enter(e)
      }} />
    }
    {single && !skip && !together && !item.automatic && <div className="quotePrompts">{(discuss ? questions : prompts).map(line => {
      const next = copy.appendPrompt(instruction, line)
      return <Button key={line} disabled={working || next.length > 1200} aria-pressed={copy.isPrompt(instruction, line)}
        onClick={() => {
          group.change(id, { note: next })
          field.current?.focus()
        }}>{copy.label(line)}</Button>
    })}</div>}
  </div>
}

// The row set defines the numbering. A newly inserted or removed pin closes the
// editor, while each saved note stays attached to its original pin ID.
export function PassageQueue(props: QueueProps) {
  const sequence = JSON.stringify(props.group.validRows.map(item => item.id))
  return <QueueContents key={sequence} {...props} />
}

function QueueContents({ group, project, draft, close, locate, remove, focusId, guest, control, highlight, reveal }: QueueProps) {
  const { english, t } = useLanguage()
  const { batchTarget } = useInspirations()
  const [preview, setPreview] = useState(false)
  const { validRows: rows, working, count } = group
  const hasRefs = group.common.length > 0 || !!group.attachments?.ids()?.length || rows.some(row => row.own?.length || group.attachments?.ids(row.id)?.length)
  useLayoutEffect(() => {
    // A skill chosen from the full library uses the same scope as the queue header.
    batchTarget.current = picked => {
      if (working) return false
      group.setCommon([...new Map([...group.common, ...picked].map(ref => [ref.id, ref])).values()])
      return true
    }
    return () => { batchTarget.current = null }
  }, [batchTarget, group, working])
  const single = rows.length === 1
  const edits = group.items.filter(row => row.mode === 'edit').length
  const shared = group.shared?.text ?? ''
  const [selection, show] = useState<{ id?: string }>({ id: single && !rows[0].automatic && !shared ? rows[0].id : undefined })
  const open = selection.id
  const [bulk, setBulk] = useState<Numbered>()
  const [composing, setComposing] = useState(false)
  const ended = useRef(-Infinity)
  const list = useRef<HTMLOListElement>(null)
  const bulkInput = useRef<HTMLTextAreaElement>(null)
  const focusNext = useRef(false)
  const anchor = useRef(focusId)
  const detailId = useId()
  const chapterFor = (item: Item) => project.revision.chapters.find(c => c.id === item.original.chapter_id)!
  const chapter = draft?.chapter ?? chapterFor(rows.find(row => row.id === open) ?? rows[0])
  const across = rows.some(row => row.original.chapter_id !== chapter.id)
  const number = project.revision.chapters.findIndex(c => c.id === chapter.id) + 1
  const title = chapterName(chapter.title, draft?.saved.body ?? chapter.body)
  const active = rows.find(row => row.id === open)
  const numbered = !!bulk
  const parsed = bulk && readNumberedNotes(bulk.text, bulk.targets)
  const invalid = parsed?.error
  const together = !numbered && (!active || !!shared)
  const pending = rows.filter(row => {
    const { mode, skip, omit } = passageState(row, group)
    return mode === 'auto' && !skip && !omit
  }).length
  const singleMode = single && passageState(rows[0], group).mode
  const disabled = !count || working || composing || group.blocked || !!invalid
  const sendLabel = !count ? t('发送', 'Send') : single ? !edits ? t('发送讨论', 'Send question') : t('确认改写并复核', 'Confirm rewrite and review') : t('一次发送 ' + count + ' 处', 'Send all (' + count + ')')
  const problem = (!composing && (invalid || group.sharedError)) || group.notice || (draft?.copies.length ? t('请先回到正文处理未保存的副本。', 'Return to the manuscript to review unsaved copies.') :
    draft?.conflict ? t('底稿已变化，请先核对正文。', 'The draft changed. Check the manuscript first.') : '')

  const current = bulk?.current ?? open
  useLayoutEffect(() => { highlight(current) }, [current, highlight])

  // Only scroll the short list. Never move the manuscript or take focus while marking it.
  useLayoutEffect(() => {
    const box = list.current
    if (!box) return
    const id = current ?? anchor.current
    const row = Array.from(box.children).find(el => el.getAttribute('data-pin') === id)
    function reveal() {
      if (!box || !(row instanceof HTMLElement)) return
      const top = row.offsetTop
      const bottom = top + row.offsetHeight - box.clientHeight
      box.scrollTop = Math.min(top, Math.max(box.scrollTop, bottom))
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(box)
    if (focusNext.current) {
      focusNext.current = false
      const field = document.getElementById(detailId)?.querySelector<HTMLTextAreaElement>('textarea:enabled')
      if (field && open) field.focus({ preventScroll: true })
      else row?.querySelector<HTMLButtonElement>('.queueSummary')?.focus({ preventScroll: true })
    }
    return () => observer.disconnect()
  }, [selection, open, current, detailId, numbered, preview])

  function choose(id?: string, source: 'row' | 'number' | 'paper' = 'row') {
    if (working || composing) return
    setPreview(false)
    if (id && invalid) {
      // Only the explicit discard control may abandon an unparsed instruction.
      bulkInput.current?.focus({ preventScroll: true })
      return
    }
    if (id) {
      anchor.current = id
      if (source !== 'paper') reveal(id, source === 'number')
    }
    focusNext.current = true
    show({ id })
    setBulk(undefined)
  }
  useImperativeHandle(control, () => ({
    expand(id) {
      if (rows.some(row => row.id === id)) choose(id, 'paper')
    },
  }))
  function followCaret(input: HTMLTextAreaElement) {
    if (!bulk || composing || input.selectionStart !== input.selectionEnd) return
    const id = targetAtCaret(input.value, input.selectionStart, bulk.targets)
    if (id === bulk.current) return
    if (id) {
      anchor.current = id
      reveal(id)
    }
    setBulk(value => value && { ...value, current: id })
  }
  function compose(value: boolean) {
    setComposing(value)
    if (!value) ended.current = performance.now()
  }
  function byNumber() {
    setPreview(false)
    if (bulk) return choose()
    const targets = rows.flatMap(({ id, instruction }, i) => group.fields[id]?.skip
      ? [] : [{ id, instruction, number: i + 1 }])
    show({})
    setBulk({ targets, text: numberedText(targets) })
  }
  // Set the initial caret before the author can select or paste a new list.
  useLayoutEffect(() => {
    const field = bulkInput.current
    if (!numbered || !field) return
    field.focus({ preventScroll: true })
    const pos = field.value.split('\n', 1)[0].length
    field.setSelectionRange(pos, pos)
  }, [numbered])
  function writeMany(text: string) {
    if (!bulk) return
    setBulk({ ...bulk, text })
    const { notes, error } = readNumberedNotes(text, bulk.targets)
    // Invalid numbering never changes a stored instruction or grants a new range.
    if (error) return
    group.writeNotes(notes)
  }
  function enter(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || composing || e.shiftKey) return
    if (bulk && !e.metaKey && !e.ctrlKey) return
    e.preventDefault()
    if (performance.now() - ended.current < 500) return
    if (single || e.metaKey || e.ctrlKey) {
      if (!disabled) void group.send()
    } else if (active) {
      choose(rows.slice(rows.indexOf(active) + 1).find(row => !group.fields[row.id]?.skip)?.id)
    }
  }

  return <div className="composer quoteComposer passageQueue">
    <section className="box editGrant" data-open={!preview && (!!active || numbered)} data-preview={preview} data-numbered={numbered}
      aria-label={singleMode === 'auto' ? t('待处理选段', 'Pending passage') : singleMode === 'discuss' ? t('讨论选段', 'Discuss passage') :
        singleMode === 'edit' ? t('改写选段', 'Rewrite passage') : t('一起交给总监', 'Send selections together')}
      onKeyDown={e => {
        if (e.key !== 'Escape' || e.nativeEvent.isComposing || working) return
        e.stopPropagation()
        if (preview) setPreview(false)
        else if (active || bulk) choose()
        else close()
      }}>
      <header>
        <strong>{!draft && <span className="proposalPrefix">{t('候选稿 · ', 'Proposal · ')}</span>}{across && !active ? t('跨章选段', 'Selections') : t('第 ' + number + ' 章', 'Ch. ' + number)}</strong><span className="queueTitle" title={title}>{across && !active ? project.title : title}</span>
        <span className="commonTitle">{t('通用', 'Shared')}</span>
        <PassageAttachments triggersOnly label={t('本批改写通用', 'All edits in this batch')} items={group.common}
          change={group.setCommon} disabled={working} addFiles={group.attachments?.add} />
        {!single && <Button className="queueByNumber" aria-label={t('按编号写', 'By number')} disabled={working || !rows.some(row => !group.fields[row.id]?.skip) || composing || !!shared}
          aria-pressed={!!bulk} title={t('在一个输入框里按选段编号填写意见', 'Write feedback by number in one box')} onClick={byNumber}>
          <RiListOrdered2 /><span>{t('按编号写', 'By number')}</span>
        </Button>}
        <Button className="foldQueue" title={t('保留意见，回到对话', 'Keep notes and return to chat')} aria-label={t('收起选段，回到对话', 'Collapse selections and return to chat')}
          disabled={working} onClick={close}>{t('收起', 'Close')}<Chevron /></Button>
      </header>
      {!preview && group.attachments && <ArchiveFiles project={project.id} ids={group.attachments.ids()}
        remove={group.attachments.remove} shared />}
      {hasRefs && <div className="attachmentCheck">
        <Button className="attachmentPreviewToggle" aria-expanded={preview} disabled={working || composing || !!invalid}
          onClick={() => setPreview(!preview)}>
          <RiAttachment2 />{preview ? t('返回编辑', 'Back to editing') : t('核对附件范围', 'Check attachments')}<Chevron />
        </Button>
        <span>{t('通用仅用于改写', 'Shared for edits only')}</span>
      </div>}
      {preview ? <AttachmentPreview group={group} choose={choose} /> : <>
      <ol className="scroll queueList" ref={list} aria-label={t('选段与意见', 'Selections and feedback')}>
        {rows.map((item, i) => {
          const { id, text } = item
          const { planned, mode, skip, omit } = passageState(item, group)
          const own = group.attachments?.ids(item.id) ?? []
          const common = planned?.mode === 'edit' ? group.attachments?.ids() ?? [] : []
          const refCount = (planned?.references?.length ?? item.own?.length ?? 0) + new Set([...own, ...common]).size
          const instruction = planned?.instruction ?? item.instruction
          const kind = skip ? t('暂缓', 'Skip') : omit ? t('不发', 'Omit') :
            mode === 'auto' ? t('待处理', 'Pending') : mode === 'discuss' ? t('讨论', 'Discuss') : t('改写', 'Edit')
          const Icon = skip || omit ? RiPauseLine : mode === 'auto' ? RiFlag2Line : mode === 'discuss' ? RiChat3Line : RiEdit2Line
          const pos = t('第 ' + (i + 1) + ' 处', 'selection ' + (i + 1))
          const selected = open === id
          const refInfo = refCount ? t('，附件 ' + refCount + ' 个', ', ' + refCount + ' attachments') : ''
          return <li key={id} className="queueRow" data-pin={id} data-active={id === current} data-skip={skip} data-omit={omit} data-mode={mode}>
            <label title={skip ? t('加入本次发送', 'Include in this message') : t('取消勾选，暂不发送', 'Uncheck to skip this selection')}>
              <Input className="queueInclude" type="checkbox" checked={!skip} disabled={working || numbered}
                aria-label={t('发送', 'Send ') + pos} onChange={e => group.change(id, { skip: !e.target.checked })} />
            </label>
            <Button className="queueJump" aria-label={t('查看' + pos + '原文', 'View original ' + pos)} title={t('查看原文', 'View original')}
              disabled={working} onClick={() => choose(id, 'number')}>
              <NumberPin className="queueIndex">{i + 1}</NumberPin>
            </Button>
            <Button className="queueSummary" aria-expanded={selected} aria-controls={selected ? detailId : undefined}
              aria-label={pos + (english ? ' · ' : '') + kind + t('，', ', ') + text + t('，', ', ') + (instruction || t('写意见', 'Add feedback')) + refInfo}
              disabled={working} onClick={() => choose(selected ? undefined : id)}>
              <span className="queueKind"><Icon aria-hidden="true" />{kind}</span>
              <span className="queueExcerpt" title={text} hidden={selected}>{across && t('第 ' + (project.revision.chapters.indexOf(chapterFor(item)) + 1) + ' 章 · ', 'Ch. ' + (project.revision.chapters.indexOf(chapterFor(item)) + 1) + ' · ')}{text}</span>
              <span className="queueNote" title={instruction} hidden={selected || numbered}>{instruction}</span>
              {selected && <span className="queuePosition">
                {t('第 ', 'Para. ')}{chapter.body.slice(0, item.start).split(/(?:\r?\n|\r)+/).length}{t(' 段 · 选中 ', ' · ')}{wordCount(text)}{t(' 字', ' chars')}
              </span>}
              {!!refCount && <span className="queueRefCount" data-inactive={!planned} title={t('本处附件 ' + refCount + ' 个', refCount + ' attachments')}><RiAttachment2 />{refCount}</span>}
              <Chevron />
            </Button>
          </li>
        })}
      </ol>
      <div id={detailId} className="queueWriting">
        {active && <RowEditor key={active.id} item={active} group={group} project={project}
          single={single} number={rows.indexOf(active) + 1} finish={() => choose()} locate={locate} remove={remove}
          compose={compose} enter={enter} />}
        {together && <GhostTextarea className="sharedInput scroll" rows={3} aria-label={t('一起告诉总监', 'Feedback for all selections')}
          maxLength={18000} value={shared} readOnly={working} aria-invalid={!!group.sharedError}
          placeholder={singleMode === 'auto' ? t('先标记，想好再说。写下问题或改写要求…', 'Decide later. Ask a question or describe an edit…') :
            single ? t('直接说说你的想法，想问或想改都可以…', 'Ask a question or describe the edit…') : t('一起告诉总监，比如第一处写得自然点，第二处为什么这样写？', 'Give feedback by number, e.g. “1. Make it flow, 2. Why this wording?”')}
          onChange={e => group.writeShared(e.target.value)}
          onCompositionStart={() => compose(true)} onCompositionEnd={() => compose(false)}
          onKeyDown={e => {
            if (!e.shiftKey && e.key === 'Enter' && !composing && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (!disabled && performance.now() - ended.current >= 500) void group.send()
            }
          }} />}
        {bulk && <div className="queueBulk">
          <div><span>{t('每处一行，沿用上面的编号', 'One selection per line. Keep the numbers above.')}</span>
            <Button className="queueDone" disabled={working || composing} onClick={() => choose()}>
              {invalid ? t('放弃未识别的输入', 'Discard unrecognized text') : t('完成', 'Done')}
            </Button>
          </div>
          <GhostTextarea ref={bulkInput} className="numberedInput scroll" aria-label={t('按编号写意见', 'Write feedback by number')} rows={3}
            value={bulk.text} readOnly={working} aria-invalid={!!invalid}
            onChange={e => writeMany(e.target.value)} onKeyDown={enter}
            onSelect={e => followCaret(e.currentTarget)}
            onCompositionStart={() => compose(true)} onCompositionEnd={() => compose(false)} />
        </div>}
      </div>
      {!!group.common.length && <div className="ideaAttachments commonAttachments">
        <AttachedList items={group.common} change={group.setCommon} disabled={working} batch />
      </div>}
      </>}
      {problem && <p role="alert">{english ? passageWarning(problem) : problem}</p>}
      <footer>
        <div aria-live="polite">
          {!count ? <span>{pending ? t('写下意见或选用途', 'Add a note or choose an action') :
            shared ? t('待确认意见', 'Review your notes') : t('勾选要发送的选段', 'Choose selections')}</span> :
            single ? <span>{edits ? t('只改选段', 'Edit selection only') : t('仅讨论，不改正文', 'Discuss only')}</span> :
            <div className="queueCounts">
              {pending > 0 && <span>{t(pending + ' 处待处理，暂不发', pending + ' pending · not sent')}</span>}
              {edits > 0 && <span>{t('待改 ' + edits + ' 处', 'Edit ' + edits)}</span>}
              {count > edits && <span>{t('讨论 ' + (count - edits) + ' 处', 'Discuss ' + (count - edits))}</span>}
            </div>}
          <small>{guest ? t('登录后保存并发送', 'Sign in to save and send') : (draft?.dirty ? t('先保存本章 · ', 'Save chapter first · ') : '') + t('本机演示 ¥0', 'Local demo ¥0')}</small>
        </div>
        <Button className="primary send groupSend" aria-label={sendLabel} aria-busy={working}
          disabled={disabled} onClick={() => void group.send()}>
          {working ? t('处理中…', 'Working…') : single || !count ? t('发送', 'Send') : sendLabel}<RiArrowUpLine />
        </Button>
      </footer>
    </section>
  </div>
}
