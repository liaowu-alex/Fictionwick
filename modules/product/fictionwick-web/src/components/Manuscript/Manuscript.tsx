import { useInspirations } from '../Inspiration/Inspiration'
import { RiLightbulbLine } from '@remixicon/react'
import { useLanguage } from '../../i18n'
import { StoryTerm } from './StoryTerm'
import { ProgressBar, Button, Input, Select, Textarea } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { RiBookmarkLine, RiChat3Line, RiEdit2Line, RiFlag2Line } from '@remixicon/react'
import { createPortal } from 'react-dom'
import { chapterName } from '../Chapters/chapterName'
import { editedChapters } from '../../hooks/chapterEdits'
import type { ReviewLink } from '../Conversation/SentNotes'
import { PassageQueue, type QueueControl } from '../Conversation/PassageQueue'
import { ChapterBar } from '../Chapters/ChapterBar'
import { DraftCopies } from './DraftCopies'
import { ReviewNotice } from './ReviewNotice'
import { PassageDialog } from './PassageDialog'
import { usePendingEdits, type LocalPreview } from './PendingEdits'
import { InlineReview } from './InlineReview'
import { ResumePassages } from '../Conversation/ResumePassages'
import { useEditGroup } from './useEditGroup'
import { bodySignature } from '../../stores/passagePins'
import { RevisionReading } from '../../pages/Compare/RevisionReading'
import { SelectionActions, PassageInk, locatePassage, revealPassage } from './SelectionActions'
import { passageState } from '../Conversation/planPassages'
import { useWorkspace } from '../../stores/workspace'
import type { Draft } from '../../hooks/useDraft'
import { memoryKinds, type Memory, type Project, type Span } from '../../types/workspace'
import { count, lengthOf, savedOffset } from '../../utils/text'

export function FirstDraft({ draft, close }: { draft: Draft; close: () => void }) {
  const { t } = useLanguage()
  const { busy, data: { project }, guest } = useWorkspace()
  const { chapter } = draft
  return <div className="composer manual">
    <div className="box">
      <div className="spread">
        <strong>{t('写入正文', 'Apply to text')}</strong>
        <Button onClick={close}>{t('回到对话', 'Back to chat')}</Button>
      </div>
      {project && project.revision.chapters.length > 1 &&
        <Select disabled={busy || draft.dirty} aria-label={t('切换章节', 'Switch chapters')} value={chapter.id} onChange={e => draft.select(e.target.value)}>
          {project.revision.chapters.map((c, i) => <option value={c.id} key={c.id}>{t(`第 ${i + 1} 章`, `Chapter ${i + 1}`)}　{c.title}</option>)}
        </Select>}
      <Textarea autoFocus aria-label={t('第一段正文', 'Opening paragraph')} placeholder={draft.receiving ? t('正在取回手稿…', 'Restoring draft…') : t('写下或粘贴第一段正文…', 'Write or paste your opening here…')} value={chapter.body}
        readOnly={busy || draft.conflict || draft.receiving} onChange={e => draft.change({ ...chapter, body: e.target.value })} />
      <div className="spread">
        <small className="muted">{count(chapter.body)} {t('字', 'chars')}　{guest ? t('暂存在当前标签页', 'Saved in this tab') : t('只保存到本项目', 'Saved to this project only')}</small>
        <Button className="primary" disabled={busy || draft.conflict || !chapter.body.trim()} onClick={async () => {
          if (await draft.submit()) close()
        }}>{t('保存正文', 'Save text')}</Button>
      </div>
    </div>
  </div>
}

function Mark({ span, close }: { span: Span; close: () => void }) {
  const { t } = useLanguage()
  const { save, busy } = useWorkspace()
  const [kind, setKind] = useState<Memory['kind']>('叙事事实')
  const [content, setContent] = useState(span.text)
  const [failed, fail] = useState(false)
  return <PassageDialog title={t('标记原句', 'Save passage')} caption={t('项目记忆', 'Story memory')} close={close} busy={busy}>
    <form className="memoryMark" onSubmit={async event => {
      event.preventDefault()
      if (await save({ kind: 'mark', span, type: kind, content: content.trim() })) close()
      else fail(true)
    }}>
      <blockquote className="reading scroll">{span.text}</blockquote>
      <label>{t('记录类型', 'Entry type')}
        <Select data-initial aria-label={t('记录类型', 'Entry type')} value={kind} onChange={e => setKind(e.target.value as Memory['kind'])}>
          {memoryKinds.map(k => <option key={k} value={k}><StoryTerm kind={k} /></option>)}
        </Select>
      </label>
      <label>{t('事实说明', 'Description')}
        <Input aria-label={t('事实说明', 'Description')} placeholder={t('谁知道了什么，或留下哪条线索？', 'Who learned what, or what clue was left?')}
          value={content} onChange={e => setContent(e.target.value)} />
      </label>
      <p className="scopeNote">{t('确认后写入本作记忆。', 'Confirm to save this to story memory.')}</p>
      {failed && <p role="alert">{t('未能确认标记，请关闭窗口查看工作台提示。', 'Could not save this passage. Close this dialog and check the studio message.')}</p>}
      <div className="passageButtons">
        <Button type="button" disabled={busy} onClick={close}>{t('取消', 'Cancel')}</Button>
        <Button className="primary" disabled={busy || !content.trim()}>{t('确认标记', 'Save passage')}</Button>
      </div>
    </form>
  </PassageDialog>
}

type PassageLink = {
  link: ReviewLink
  highlight?: Span
  queueSlot: HTMLDivElement | null
  conversation: (visible: boolean) => void
}
export function Manuscript({ project, draft, write, onReadAll, ...link }: PassageLink & {
  project: Project; draft: Draft; write?: () => void; onReadAll: () => void
}) {
  return <>
    <ChapterBar onReadAll={onReadAll} draft={draft} chapters={editedChapters(project.revision.chapters, draft.edits)} write={write} />
    <DraftCopies draft={draft} />
    <ReviewNotice project={project} />
    {draft.reviews.loaded && <ChapterEditor {...link} key={project.id + '/' + draft.chapter.id} project={project} draft={draft} />}
  </>
}

function ChapterEditor({ project, draft, highlight, queueSlot, conversation, link }: PassageLink & { project: Project; draft: Draft }) {
  const { t } = useLanguage()
  const { chapter, dirty, conflict } = draft
  const { revision } = project
  const { chapters } = revision
  const { busy, guest, save } = useWorkspace()
  const inspirations = useInspirations()
  const editor = useRef<HTMLTextAreaElement>(null)
  const edits = usePendingEdits(project.id, revision.id, chapter, !!guest, draft)
  const [focusPin, focus] = useState<string>()
  const [activePin, setActivePin] = useState<string>()
  const queueControl = useRef<QueueControl>(null)
  const [preview, read] = useState<LocalPreview>()
  const reader = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (preview) reader.current?.focus({ preventScroll: true })
  }, [preview])
  const [applying, setApplying] = useState(false)
  const baseline = guest ? guest.trial.original : draft.saved
  const modified = baseline && (baseline.title !== chapter.title || baseline.body !== chapter.body)
  const [panel, show] = useState<'memory'>()
  const savedReview = draft.reviews.value.chapters[chapter.id]
  const [queued, queue] = useState(() => !!guest?.trial.opinions?.open || savedReview?.view === 'queue')
  const [editingTitle, setEditingTitle] = useState(false)
  const [review, setReview] = useState(() => savedReview?.view === 'review')
  function openReview() {
    queue(false)
    setReview(true)
    conversation(false)
  }
  const group = useEditGroup(project, draft, edits, openReview, (hasReview, failed) => {
    if (!hasReview) {
      queue(failed)
      conversation(true)
    }
  })
  const reviewing = review && !!group.round
  const resumeReview = useEffectEvent(() => { void group.restore?.() })
  const canResume = review && !!group.restore && !group.blocked
  useEffect(() => { if (canResume) resumeReview() }, [canResume])
  const { saveReview } = draft
  useLayoutEffect(() => {
    if (guest || !edits.ready || !edits.valid.length) return
    saveReview(chapter.id, { view: review ? 'review' : queued ? 'queue' : 'folded' })
  }, [guest, edits.ready, edits.valid, saveReview, chapter.id, review, queued])
  const visible = queued && !!group.validRows.length && !reviewing && !preview
  const marks = edits.valid.map(pin => passageState(pin, group))
  const deferred = marks.filter(mark => mark.skip || mark.omit).length
  const rewriting = marks.filter(mark => !mark.skip && !mark.omit && mark.mode === 'edit').length
  const discussing = marks.filter(mark => !mark.skip && !mark.omit && mark.mode === 'discuss').length
  const marked = marks.length - rewriting - discussing - deferred
  const editableProject = !dirty || conflict ? project : { ...project, revision: { ...revision,
    chapters: editedChapters(chapters, draft.edits) } }
  // Keep unsent visitor feedback with this tab's trial only. It grants no access.
  const persistDraft = useEffectEvent(() => {
    if (!guest || busy || !edits.ready) return
    const old = guest.trial.passage
    if (old) {
      const original = { start: old.start, end: old.end, text: old.text, revision_id: revision.id, chapter_id: chapter.id }
      const id = edits.mark(original, old.mode)
      if (id) {
        group.change(id, { note: old.instruction, context: old.context, original })
        guest.setPassage(undefined)
        showQueue(id)
      }
      return
    }
    const rows = group.validRows.map(({ id, instruction, own }) => ({ id, own, note: instruction, skip: !!group.fields[id]?.skip }))
    guest.keepOpinions(rows.length ? { open: queued, rows, common: group.common, shared: group.shared } : undefined)
  })
  useEffect(() => { persistDraft() }, [edits.ready, edits.valid, group.fields, group.common, group.shared, queued, busy])
  const [writeError, failWrite] = useState('')
  const [span, setSpan] = useState<Span>()

  const [hint, setHint] = useState(false)
  const index = chapters.findIndex(c => c.id === chapter.id)
  const words = count(chapter.body)
  const total = lengthOf(editableProject.revision.chapters)
  const selected = span?.revision_id === revision.id && span.chapter_id === chapter.id &&
    chapter.body.slice(span.start, span.end) === span.text ? span : undefined
  function select(area: HTMLTextAreaElement) {
    const start = savedOffset(chapter.body, area.selectionStart)
    const end = savedOffset(chapter.body, area.selectionEnd)
    const text = chapter.body.slice(start, end)
    const valid = text.trim() && !/[\ud800-\udfff]/u.test(text)
    setHint(false)
    const next = valid ? { chapter_id: chapter.id, start, end, text, revision_id: revision.id } : undefined
    setSpan(current => next && current && current.revision_id === next.revision_id &&
      current.start === start && current.end === end && current.text === text ? current : next)
  }
  // Some touch browsers dispatch selection changes only on the textarea.
  // React's document-level selection tracking misses those native events.
  const nativeSelection = useEffectEvent(() => {
    const field = editor.current
    if (field && field === document.activeElement && !panel && field.selectionStart !== field.selectionEnd) select(field)
  })
  useEffect(() => {
    const field = editor.current!
    field.addEventListener('select', nativeSelection)
    return () => field.removeEventListener('select', nativeSelection)
  }, [])
  function revise(mode: 'edit' | 'discuss' | 'auto' = 'edit', selection = selected) {
    if (!selection) {
      editor.current?.focus({ preventScroll: true })
      setHint(true)
      return
    }
    const id = group.mark(selection, mode)
    if (!id) return
    group.clearDiscussion()
    dismiss()
    showQueue(id)
  }
  function showQueue(id?: string) {
    focus(id)
    setReview(false)
    queue(true)
    conversation(true)
  }
  function openNote(id: string) {
    if (group.working) return
    dismiss()
    showQueue(id)
    // The composer can be folded, in reading focus, or in a closed drawer.
    requestAnimationFrame(() => queueControl.current?.expand(id))
  }
  function reveal(id: string, showPaper = false) {
    const pin = edits.valid.find(row => row.id === id)
    if (!editor.current || !pin) return
    if (showPaper) conversation(false)
    revealPassage(editor.current, chapter.body, pin)
  }
  function close() {
    setHint(false)
    setSpan(undefined)
    show(undefined)
  }
  function dismiss() {
    const area = editor.current
    if (area) area.setSelectionRange(area.selectionEnd, area.selectionEnd)
    close()
  }
  function locate(id: string) {
    const row = group.validRows.find(item => item.id === id)
    if (!row) return
    const target = { ...row.original, start: row.start, end: row.end, text: row.text }
    conversation(false)
    show(undefined)
    requestAnimationFrame(() => {
      if (editor.current) {
        locatePassage(editor.current, chapter.body, target)
        setSpan(target)
      }
    })
  }

  const staged = preview?.ranges
  const batch = preview?.group
  const current = preview?.ranges ? preview.chapter : preview?.result
  const changedUnderneath = current && (current.id !== chapter.id || current.body !== chapter.body ||
    current.title !== chapter.title || conflict || (batch && (dirty || revision.id !== batch.revision ||
      batch.ids.some(id => !project.candidates.some(c => c.id === id && c.status === 'ready') ||
        project.holds?.some(h => h.target_id === id)))))
  function leavePreview() {
    if (applying) return
    read(undefined)
    failWrite('')
    if (!staged) requestAnimationFrame(() => editor.current?.focus({ preventScroll: true }))
  }
  async function applyEdits() {
    if (!preview || !staged || busy || applying || changedUnderneath) return
    setApplying(true)
    failWrite('')
    const digest = await bodySignature(preview.result.body).catch(() => undefined)
    const area = editor.current
    if (area?.isConnected && area.value === preview.chapter.body.replace(/\r\n?/g, '\n') && !area.readOnly) {
      if (batch) {
        if (!await save({ kind: 'accept_group', candidate_ids: batch.ids })) {
          failWrite(t('未确认写入，请核对当前版本。', 'Save not confirmed. Check the current version.'))
          setApplying(false)
          return
        }
        group.reset(true)
        setReview(false)
      } else draft.change(preview.result)
      edits.finish(staged, digest)
      read(undefined)
      requestAnimationFrame(() => area.focus({ preventScroll: true }))
    }
    setApplying(false)
  }
  return <>
    {preview && <>
      <section ref={reader} tabIndex={-1} className="scroll manuscript manualPreview" aria-label={batch ? t('采纳预览', 'Preview accepted edits') : t('我的修改预览', 'Preview my edits')} data-staged={!!staged}
        onKeyDown={e => { if (e.key === 'Escape') leavePreview() }}>
        <RevisionReading chapters={editableProject.revision.chapters.map(c => c.id === chapter.id ? preview.chapter : c)}
          chapterId={chapter.id} after={preview.result.body} afterTitle={preview.result.title}
          author={batch ? t('总监建议', 'Director suggestions') : t('我的修改', 'My edits')} ranges={staged} />
      </section>
      <footer className="manualActions">
        {changedUnderneath || writeError ? <small role="alert">{writeError || t('正文或改写依据已变化，请重新核对。', 'The text or the basis for these edits changed. Please review again.')}</small> :
          <small>{batch ? t(`已选 ${batch.ids.length} 处，尚未写入`, `${batch.ids.length} selected, not yet applied`) : staged ? t('预览中，正文未变', 'Preview only. Text unchanged.') : guest ? t('本页暂存', 'Saved in this tab') : t('尚未保存', 'Unsaved')}</small>}
        <Button className="accent" disabled={applying} onClick={leavePreview}>{batch ? t('返回审阅', 'Back to review') : staged ? t('返回修改', 'Back to changes') : t('返回编辑', 'Back to editor')}</Button>
        {staged && <Button className="primary" onClick={applyEdits}
          disabled={!!changedUnderneath || busy || applying}>{batch ? applying ? t('写入中…', 'Applying…') : t('写入正文', 'Apply to text') : t('应用修改', 'Apply edits')}</Button>}
      </footer>
    </>}
    {panel === 'memory' && selected && !dirty && <Mark span={selected} close={dismiss} />}
    {draft.reviews.unavailable && <small className="reviewStorageNotice" role="status">{t('本机存储受限，离开前请备份批注。', 'Local storage is limited. Copy your notes before leaving.')}</small>}
    {queueSlot && !visible && !reviewing && !preview && !!group.validRows.length && createPortal(
      <ResumePassages count={group.validRows.length} onOpen={() => activePin ? openNote(activePin) : showQueue()} />,
      queueSlot)}
    {queueSlot && visible && createPortal(
      <PassageQueue group={group} draft={draft} project={editableProject} guest={!!guest && !guest.signed}
        control={queueControl} highlight={setActivePin} reveal={reveal}
        focusId={focusPin} locate={locate} close={() => queue(false)}
        remove={group.remove} />, queueSlot)}
    {queueSlot && !visible && !reviewing && !preview && !dirty && !busy &&
      group.discussed?.revision_id === revision.id && createPortal(
        <Button className="secondary toPassage" onClick={() => revise('edit', group.discussed)}>{t('按这个方向改写选段', 'Rewrite this passage in this direction')}</Button>,
        queueSlot)}
    {reviewing && !preview && <InlineReview group={group} link={link} conversation={conversation} back={() => setReview(false)} preview={read} />}
    <section className="scroll manuscript passageEditor" hidden={!!preview || reviewing}
      onBlur={e => { if (!panel && !e.currentTarget.contains(e.relatedTarget)) close() }}>
      <article className="page writingSheet" onKeyDown={event => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) dismiss()
        if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's' ||
          event.altKey || event.shiftKey || event.nativeEvent.isComposing) return
        event.preventDefault()
        if (busy || conflict) return
        if (guest) guest.keep()
        else if (dirty) void draft.submit()
      }}>
        <span className="chapterOrdinal">{t(`第 ${index + 1} 章`, `Chapter ${index + 1}`)}</span>
        <Input className="chapterTitle" aria-label={t('章节标题', 'Chapter title')} placeholder={t('章节标题', 'Chapter title')} value={!editingTitle && chapter.title ? chapterName(chapter.title, draft.saved.body) : chapter.title}
          onBlur={() => setEditingTitle(false)}
          readOnly={busy || conflict} onChange={e => { setEditingTitle(true); close(); draft.change({ ...chapter, title: e.target.value }) }} />
        <Textarea ref={editor} className="script" aria-label={t('章节正文', 'Chapter text')} placeholder={t('在这里落笔，或先和总监聊聊你的故事。', 'Start writing here, or talk through your idea with the director.')}
          spellCheck={false} value={chapter.body} readOnly={busy || conflict || draft.saving || edits.checking}
          onSelect={e => select(e.currentTarget)} onMouseUp={e => select(e.currentTarget)}
          onChange={e => {
            close()
            const { value, selectionStart } = e.currentTarget
            edits.typing(value, selectionStart)
            group.clearDiscussion()
            draft.change({ ...chapter, body: value })
          }} />
      </article>
      {!preview && !reviewing && !!edits.valid.length &&
        <PassageInk pins={edits.valid} body={chapter.body} editor={editor}
          active={visible ? activePin : undefined} group={group} pick={openNote} />}
      {!preview && !dirty && highlight?.chapter_id === chapter.id && highlight.revision_id === revision.id &&
        chapter.body.slice(highlight.start, highlight.end) === highlight.text &&
        <PassageInk span={highlight} body={chapter.body} editor={editor} />}
      {selected && !panel && <SelectionActions editor={editor} span={selected} close={dismiss}>
        <Button data-mode="edit" disabled={busy || conflict || !edits.ready || group.working} onClick={() => revise()}>
          <RiEdit2Line />{t('让总监改写', 'Rewrite')}
        </Button>
        <Button data-mode="discuss" disabled={busy || conflict || !edits.ready || group.working} onClick={() => revise('discuss')}>
          <RiChat3Line />{t('与总监讨论', 'Discuss')}
        </Button>
        <Button className="markPassage" data-mode="auto" title={t('先标记，写意见时再决定用途', 'Mark it now and decide what to do later')}
          disabled={busy || conflict || !edits.ready || group.working} onClick={() => revise('auto')}>
          <RiFlag2Line />{t('标记', 'Mark')}
        </Button>
        <Button className="rememberSentence" aria-label={t('收藏灵感', 'Save as inspiration')} title={t('收藏灵感', 'Save as inspiration')}
          onClick={() => { inspirations.collect(selected.text); dismiss() }}><RiLightbulbLine /></Button>
        {!guest && !dirty && <>
          <Button className="rememberSentence" aria-label={t('标记原句', 'Save passage')} title={t('将原句记入项目记忆', 'Add this passage to story memory')} disabled={busy || conflict} onClick={() => show('memory')}>
            <RiBookmarkLine />
          </Button>
        </>}
      </SelectionActions>}
    </section>
    {!preview && (hint || edits.message) && <p className="passageNotice" role="status">
      {hint ? t('选字后可直接打字，或先标记几处，再一起告诉总监。', 'Select text to replace it, or mark several passages and send them together.') : edits.message}
    </p>}
    <footer className="spread small muted paperFooter" hidden={!!preview || reviewing}>
      <div className="row">
        <span className="pc">{t('本章', 'Chapter')} {words} {t('字', 'chars')}</span>
        <span>{t('全文', 'Total')} {total} {t('字', 'chars')}</span>
        <span className="pc"> / {project.goal.toLocaleString(t('zh-CN', 'en'))}</span>
        {project.goal > 0 && <ProgressBar size="sm" className="pc" aria-label={t('全篇目标进度', 'Story length progress')}
          value={Math.min(total, project.goal)} maxValue={project.goal} />}
      </div>
      <div className="row">
        {modified && <Button className="accent seeRevisions" disabled={busy || conflict} onClick={() => {
          dismiss()
          read({ chapter: { ...baseline, id: chapter.id }, result: chapter })
        }}>{t('查看修改', 'View edits')}</Button>}
        {!!edits.valid.length && <Button className="accent pendingCount" title={t('查看待发选段', 'View marked passages')} disabled={busy || conflict || !edits.ready}
          onClick={() => showQueue()}><RiFlag2Line />{[marked && t('待处理 ', 'Pending ') + marked, rewriting && t('待改 ', 'Rewrite ') + rewriting,
            discussing && t('讨论 ', 'Discuss ') + discussing, deferred && t('暂缓 ', 'Skip ') + deferred].filter(Boolean).join(' · ')}</Button>}
        {((group.round && !group.stale) || group.restore) && <Button className="accent reopenGroup"
          disabled={group.blocked} onClick={() => group.round ? openReview() : void group.restore?.()}>{t('审阅建议', 'Review edits')}</Button>}
        {/* Preserve the neighbouring chapter controls' hit targets through blur and pointerup. */}
        <Button className="accent helpSelect" style={{ visibility: selected ? 'hidden' : undefined }}
          disabled={busy || conflict || !!selected} onClick={() => revise()}>
          <RiEdit2Line />{t('改写选段', 'Rewrite')}
        </Button>
        <Button className="icon" aria-label={t('上一章', 'Previous chapter')} disabled={dirty || busy || !index}
          onClick={() => draft.select(chapters[index - 1].id)}><Chevron direction="left" /></Button>
        {index + 1} / {chapters.length}
        <Button className="icon" aria-label={t('下一章', 'Next chapter')} disabled={dirty || busy || index === chapters.length - 1}
          onClick={() => draft.select(chapters[index + 1].id)}><Chevron direction="right" /></Button>
      </div>
    </footer>
  </>
}
