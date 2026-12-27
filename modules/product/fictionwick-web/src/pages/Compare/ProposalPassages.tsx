import { ArchiveFiles } from '../../components/Conversation/ArchiveFiles'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { RiArrowLeftSLine, RiArrowRightSLine, RiChat3Line, RiEdit2Line, RiFlag2Line, RiLightbulbLine } from '@remixicon/react'
import { Button, NumberPin, Textarea, Disclosure, Summary } from '../../boardui'
import { useLanguage } from '../../i18n'
import { savedOffset } from '../../utils/text'
import { FullTextField } from '../../components/Chapters/ReadAll'
import { PassageInk, SelectionActions } from '../../components/Manuscript/SelectionActions'
import { RevisionInk } from '../../components/Manuscript/RevisionInk'
import { PassageQueue } from '../../components/Conversation/PassageQueue'
import { ResumePassages } from '../../components/Conversation/ResumePassages'
import { useInspirations } from '../../components/Inspiration/Inspiration'
import { PassageAttachments } from '../../components/Inspiration/PassageAttachments'
import { ReferenceNames } from '../../components/Inspiration/ReferenceNames'
import { tagNames } from '../../stores/inspirations'
import type { Span } from '../../types/workspace'
import type { ProposalBatch, ProposalMark } from './proposalNotes'
import type { ProposalDesk, ProposalGroup } from './useProposalGroup'
import './proposalPassages.css'

export function ProposalField({ notes, item, number, size }: Pick<ComponentProps<typeof FullTextField>, 'item' | 'number' | 'size'> & {
  notes: ProposalGroup
}) {
  const { t } = useLanguage()
  const inspirations = useInspirations()
  const editor = useRef<HTMLTextAreaElement>(null)
  const [span, setSpan] = useState<Span>()
  const { body, id } = item
  const revision = notes.paper.revision.id
  const pins = notes.validRows.filter(row => row.chapter_id === id && !row.status &&
    (!notes.reviewing || row.replies)).map(row => ({ ...row, revision }))
  function select(field: HTMLTextAreaElement) {
    if (field !== document.activeElement) return
    const start = savedOffset(body, field.selectionStart)
    const end = savedOffset(body, field.selectionEnd)
    const text = body.slice(start, end)
    if (!text.trim() || /[\ud800-\udfff]/u.test(text)) return setSpan(undefined)
    setSpan(old => old?.start === start && old.end === end && old.text === text ? old :
      { start, end, text, chapter_id: id, revision_id: revision })
  }
  const onSelect = useEffectEvent(() => { if (editor.current) select(editor.current) })
  useEffect(() => {
    const field = editor.current!
    field.addEventListener('select', onSelect)
    return () => field.removeEventListener('select', onSelect)
  }, [])
  function close() {
    setSpan(undefined)
    const field = editor.current
    if (field) field.setSelectionRange(field.selectionEnd, field.selectionEnd)
  }
  function add(mode: 'edit' | 'discuss' | 'auto') {
    if (span) notes.mark(span, mode)
    close()
  }
  return <div className="proposalField passageEditor"
    onKeyDown={e => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) close() }}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setSpan(undefined) }}>
    <FullTextField item={item} number={number} size={size} readOnly={notes.unavailable} fieldRef={editor} select={select}
      change={(body, cursor) => { setSpan(undefined); notes.change(item, body, cursor) }} />
    {!!pins.length && <PassageInk pins={pins} body={body} editor={editor} orders={notes.orders}
      active={notes.active} group={notes.reviewing ? undefined : notes.group} pick={id => { close(); notes.focus(id, true) }} />}
    {span && !notes.unavailable && body.slice(span.start, span.end) === span.text &&
      <SelectionActions editor={editor} span={span} close={close}>
        {!notes.reviewing && <>
          <Button data-mode="edit" onClick={() => add('edit')}><RiEdit2Line />{t('让总监改写', 'Rewrite')}</Button>
          <Button data-mode="discuss" onClick={() => add('discuss')}><RiChat3Line />{t('与总监讨论', 'Discuss')}</Button>
          <Button className="markPassage" data-mode="auto" title={t('先标记，写意见时再决定用途', 'Mark it now and decide what to do later')}
            onClick={() => add('auto')}><RiFlag2Line />{t('标记', 'Mark')}</Button>
        </>}
        <Button className="rememberSentence" aria-label={t('收藏灵感', 'Save as inspiration')}
          title={t('收藏灵感', 'Save as inspiration')} onClick={() => { inspirations.collect(span.text); close() }}>
          <RiLightbulbLine />{notes.reviewing && t('收藏灵感', 'Save as inspiration')}
        </Button>
      </SelectionActions>}
  </div>
}

function Receipt({ row, order, onClick, selected, project }: {
  project?: string
  row: ProposalMark; order: number; onClick?: () => void; selected?: boolean
}) {
  const { t, english } = useLanguage()
  const [expanded, show] = useState(false)
  const opened = selected || expanded
  const node = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const item = node.current
    const list = item?.parentElement
    if (!item || !list || !selected) return
    if (item.offsetTop < list.scrollTop || item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = item.offsetTop
    }
  }, [selected, row.replies])
  return <div className="proposalReceipt" ref={node} data-mode={row.mode} data-active={selected}>
    <Button aria-current={selected || undefined} aria-expanded={!!opened} onClick={onClick ?? (() => show(!expanded))}>
      <NumberPin>{order}</NumberPin><span className="cut" title={row.text}>{row.text}</span>
      <small>{!row.replies ? t('未发送', 'Unsent') : row.status === 'expired' ? t('原句已改', 'Changed') : row.status === 'applied' ? t('已采纳', 'Applied')
        : row.status === 'kept' ? row.mode === 'edit' ? t('保留原句', 'Kept') : t('已阅', 'Reviewed')
          : row.mode === 'edit' ? t('改写', 'Edit') : t('讨论', 'Discuss')}</small>
    </Button>
    {opened && project && <ArchiveFiles project={project} ids={row.fileIds} />}
    {opened && !row.replies && <div className="proposalUnsent">
      {row.instruction && <p>{row.instruction}</p>}
      {row.own && <ReferenceNames items={row.own} />}
    </div>}
    {opened && row.replies?.map((reply, i) => <div className="proposalExchange" key={i}>
      {i < row.replies!.length - 1 && project && <>
        {reply.commonInstruction && <p>{reply.commonInstruction}</p>}
        <ArchiveFiles project={project} ids={reply.fileIds} />
        <ArchiveFiles project={project} ids={reply.commonFiles} shared />
      </>}
      <p>{reply.instruction}</p>
      {reply.references && <ReferenceNames items={reply.references} />}
      <small>{!reply.references && [...(reply.skills ?? []), tagNames(reply.tags, english)].filter(Boolean).join(' · ')} {!!reply.at && <time dateTime={new Date(reply.at).toISOString()}>
        {new Date(reply.at).toLocaleTimeString(english ? 'en-GB' : 'zh-CN')}</time>}</small>
      <p>{reply.error || reply.text || t('删除这段', 'Delete this passage')}</p>
    </div>)}
  </div>
}

export function BatchReceipt({ batch, number, project }: { batch: ProposalBatch; number: number; project: string }) {
  const { t } = useLanguage()
  return <Disclosure>
    <Summary>{batch.pending ? t('候选稿 · 未完成的批注', 'Proposal · Unfinished notes') :
      t('候选稿 · 第 ' + number + ' 次意见', 'Proposal notes · Round ' + number)} · {batch.rows.length}</Summary>
    <div className="proposalList scroll">
      <ArchiveFiles project={project} ids={batch.fileIds} shared />
      {batch.spoken && <p>{batch.spoken}</p>}
      {batch.common && <ReferenceNames items={batch.common.map(item => ({ ...item, scope: 'batch' }))} />}
      {batch.rows.map((row, j) => <Receipt project={project} row={row} key={row.id} order={row.ordinal ?? j + 1} />)}
    </div>
  </Disclosure>
}

export function ProposalConversation({ notes, desk }: { notes: ProposalGroup; desk: ProposalDesk }) {
  const { t } = useLanguage()
  const { value, group, reviewing } = notes
  const queue = notes.queue && !reviewing && group.validRows.length > 0
  return <>
    {desk.queueSlot && !queue && !reviewing && group.validRows.length > 0 && createPortal(
      <ResumePassages count={group.validRows.length} onOpen={() => { notes.open(true); desk.showChat() }} />, desk.queueSlot)}
    {desk.queueSlot && queue && createPortal(
      <PassageQueue project={notes.paper} guest={false} group={group} control={notes.control}
        highlight={notes.highlight} reveal={notes.reveal} locate={id => notes.reveal(id, true)}
        remove={notes.remove} close={() => notes.open(false)} />, desk.queueSlot)}
    {desk.proposalSlot && (!!value.history.length || reviewing) && createPortal(
      <section className="proposalNotes">
        {value.history.map((batch, i) => <BatchReceipt project={notes.paper.id} key={i} batch={batch} number={i + 1} />)}
        {reviewing && <>
          <h3>{t('我的意见 · 候选稿', 'My notes · Proposal')}</h3>
          <div className="proposalList scroll">
            <ArchiveFiles project={notes.paper.id} ids={value.fileIds} shared />
            {value.shared && <p>{value.shared.text}</p>}
            {notes.validRows.filter(row => row.replies).map(row =>
              <Receipt row={row} project={notes.paper.id} key={row.id} order={notes.orders[row.id]} selected={notes.active === row.id}
                onClick={row.status ? undefined : () => notes.focus(row.id)} />)}
          </div>
        </>}
      </section>, desk.proposalSlot)}
  </>
}

function Suggestion({ row, notes }: { row: ProposalMark; notes: ProposalGroup }) {
  const { t } = useLanguage()
  const { redo } = row
  const reply = row.replies!.at(-1)!
  const question = row.mode === 'discuss'
  const list = notes.suggestions
  const index = list.indexOf(row)
  return <section className="proposalRevision scroll" data-mode={row.mode} aria-label={t('逐条审阅', 'Review suggestions')}>
    <div className="revisionNav">
      <Button onClick={() => notes.focus(row.id, true)} title={t('查看当时的意见', 'See original request')}>
        <NumberPin>{notes.orders[row.id]}</NumberPin>{question ? t('总监答复', 'Reply') : t('改写建议', 'Suggestion')}
      </Button>
      <small>{index + 1} / {list.length}</small>
      <Button className="icon" aria-label={t('上一处', 'Previous')} disabled={index < 1}
        onClick={() => notes.focus(list[index - 1].id)}><RiArrowLeftSLine /></Button>
      <Button className="icon" aria-label={t('下一处', 'Next')} disabled={index + 1 >= list.length}
        onClick={() => notes.focus(list[index + 1].id)}><RiArrowRightSLine /></Button>
    </div>
    <div className="revisionProposal scroll">{reply.error ? <span role="status">{reply.error}</span> : question ? reply.text : <RevisionInk before={row.text} after={reply.text} />}</div>
    {redo && <PassageAttachments label={t('本次重改', 'This retry')} items={redo.references}
      change={references => notes.revise(row.id, { ...redo, references })} disabled={notes.unavailable} />}
    {redo && <Textarea rows={2} value={redo.instruction} readOnly={notes.unavailable} maxLength={1200}
      onChange={e => notes.revise(row.id, { ...redo, instruction: e.currentTarget.value })}
      aria-label={t('重改要求', 'New feedback')} placeholder={t('再说说想怎么改…', 'Add feedback…')} />}
    {notes.message && <small role="status">{notes.message}</small>}
    <div className="revisionChoice">
      {redo ? <>
        <Button disabled={notes.working} onClick={() => notes.revise(row.id)}>{t('取消', 'Cancel')}</Button>
        <Button className="primary" disabled={notes.unavailable} onClick={() => void notes.send({ row, ...redo })}>{t('重新发送', 'Send again')}</Button>
      </> : <>
        <Button disabled={notes.unavailable} onClick={() => notes.resolve(row, false)}>{question ? t('已阅', 'Done') : t('保留原句', 'Keep original')}</Button>
        {(!question || reply.error) && <>
          <Button disabled={notes.unavailable} onClick={() => notes.revise(row.id, { instruction: '', references: row.references ?? [] })}>{t('让总监重改', 'Try again')}</Button>
          {!reply.error && <Button className="primary" disabled={notes.unavailable} onClick={() => notes.resolve(row, true)}>{t('采纳这处', 'Apply edit')}</Button>}
        </>}
      </>}
    </div>
  </section>
}

export function ProposalReview({ notes }: { notes: ProposalGroup }) {
  const { t } = useLanguage()
  return notes.current ? <Suggestion key={notes.current.id} notes={notes} row={notes.current} /> : <>
    <small role="status">{notes.message}</small>
    <Button onClick={() => notes.finish()}>{t('结束审阅', 'Finish review')}</Button>
  </>
}
