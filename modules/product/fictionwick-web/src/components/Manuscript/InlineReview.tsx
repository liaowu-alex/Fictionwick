import { useLanguage } from '../../i18n'
import { Button, NumberPin, Textarea } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import type { ReviewLink } from '../Conversation/SentNotes'
import { PassageAttachments } from '../Inspiration/PassageAttachments'
import { Fragment, useEffectEvent, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { RiCheckLine, RiRefreshLine } from '@remixicon/react'
import { chapterName } from '../Chapters/chapterName'
import { RevisionInk, RevisionLegend } from './RevisionInk'
import { revisionParts, type RevisionPart } from './revisionDiff'
import { joinNote } from './passage'
import type { LocalPreview } from './PendingEdits'
import type { useEditGroup } from './useEditGroup'
import './inlineReview.css'

type Group = ReturnType<typeof useEditGroup>
type Row = NonNullable<Group['round']>['rows'][number]

const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : undefined

// Keep the pin and its first glyph together at a line break. Only this glyph
// needs dedicated space above it, so a long revision can wrap normally.
function ReviewText({ before, after, pin }: { before: string; after?: string; pin: ReactNode }) {
  const parts = useMemo(() => revisionParts(before, after ?? before), [before, after])
  const render = (items: RevisionPart[]) => after === undefined
    ? <mark>{items[0].text}</mark>
    : <RevisionInk before={before} after={after} parts={items} />
  const first = parts[0]
  const glyph = first && graphemes?.segment(first.text).containing(0)?.segment
  // Preserve whitespace-only changes and their existing accessible labels.
  if (!glyph?.trim() || (first.kind !== 'same' && first.text !== glyph && first.text.trimEnd() === glyph)) {
    return <>{pin}{parts.length > 0 && render(parts)}</>
  }
  const rest = parts.slice(1)
  if (first.text.length > glyph.length) rest.unshift({ ...first, text: first.text.slice(glyph.length) })
  return <>
    <span className="spotLead">{pin}{render([{ ...first, text: glyph }])}</span>
    {rest.length > 0 && render(rest)}
  </>
}

// Place controls after their paragraph. Several edits in one sentence share
// the same stretch of prose, even when they are adjacent or contain newlines.
function sections(body: string, rows: Row[]) {
  const groups: { start: number; end: number; edits: { row: Row; index: number }[] }[] = []
  let start = 0
  let edits: (typeof groups)[number]['edits'] = []
  rows.forEach((row, i) => {
    edits.push({ row, index: i + 1 })
    const next = rows[i + 1]?.start ?? body.length
    const gap = body.slice(row.end, next)
    const line = /\r\n?|\n/.exec(gap)
    if (!line && rows[i + 1]) return
    const end = line ? row.end + line.index + line[0].length : body.length
    groups.push({ start, end, edits })
    start = end
    edits = []
  })
  if (start < body.length) groups.push({ start, end: body.length, edits: [] })
  return groups
}

function Choice({ group, body, row, index, active, select, locate }: {
  group: Group; body: string; row: Row; index: number; active: boolean
  select: () => void; locate: () => void
}) {
  const { t } = useLanguage()
  const retryDraft = group.retryDraft(row.id)
  const editing = !!retryDraft
  const refs = retryDraft?.references ?? row.references ?? []
  const note = retryDraft?.text ?? ''
  const cancel = () => group.writeRetry(row.id)
  const locked = group.blocked || group.stale
  const unavailable = group.restricted(row)
  const text = row.reply?.text
  const taken = !!row.taken
  const warning = text !== undefined && joinNote(body.slice(Math.max(0, row.start - 90), row.start),
    row.text, text, body.slice(row.end, row.end + 90))
  function retry() {
    if (locked) return
    void group.redo(row, note, refs)
  }
  return <li className="reviewSpot" data-index={index} data-pin={row.id} data-taken={taken} data-active={active}
    aria-busy={!!row.pending} onFocus={select} onPointerDown={select}>
    <div className="spotLine">
      <Button className="spotAnchor" aria-label={t(`定位第 ${row.ordinal} 处原文`, `Find original passage ${row.ordinal}`)} onClick={locate}>
        <span className="spotNumber"><NumberPin>{row.ordinal}</NumberPin></span>
        <span className="cut" title={row.instruction}>{row.instruction || t('润色选段', 'Polish this passage')}</span>
      </Button>
      {row.pending ? <small role="status">{t('等待总监回复…', 'Waiting for the director…')}</small> : !editing && <>
        <Button className="redoEdit" disabled={locked} onClick={() => group.writeRetry(row.id, { text: '', references: row.references ?? [] })}>
          <RiRefreshLine />{t('重新改', 'Try again')}
        </Button>
        {text !== undefined && <Button className="takeEdit" aria-pressed={taken}
          disabled={locked || (!taken && unavailable)} onClick={() => group.take(row.id)}>
          <RiCheckLine />{taken ? t('取消选择', 'Deselect') : t('采纳', 'Accept')}
        </Button>}
      </>}
    </div>
    {row.error && <small role="alert">{row.error}</small>}
    {unavailable && <small role="alert">{t('这条建议已失效或需复核，其余建议仍可单独采纳。', 'This suggestion needs review or has expired. You can still accept the others.')}</small>}
    {warning && <small role="status">{warning}</small>}
    {editing && !row.pending && <div className="spotRetry">
      <PassageAttachments label={t('本次重改', 'This retry')} items={refs} change={references => group.writeRetry(row.id, { text: note, references })} disabled={locked} />
      <Textarea autoFocus rows={1} value={note} maxLength={1200} disabled={locked}
        aria-label={t(`第 ${row.ordinal} 处重改意见`, `Revision request for passage ${row.ordinal}`)} placeholder={t('想怎么改？留空换一种写法', 'What should change? Leave blank for a different take.')}
        onChange={event => group.writeRetry(row.id, { text: event.target.value, references: refs })} onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') {
            event.stopPropagation()
            cancel()
          } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            retry()
          }
        }} />
      <Button onClick={cancel}>{t('取消', 'Cancel')}</Button>
      <Button className="sendAgain" disabled={locked} onClick={retry}>{t('只重改此处', 'Retry this one')}</Button>
    </div>}
  </li>
}

// Scroll inside the manuscript only. A long passage may not fit together with
// its controls, so the numbered markers work in both directions.
function reveal(sheet: HTMLElement | null, index: number, targetType: 'phrase' | 'actions' | 'initial' = 'phrase') {
  const actions = targetType === 'actions'
  const where = actions ? '.reviewSpot' : '.reviewPhrase'
  const target = sheet?.querySelector<HTMLElement>(where + '[data-index="' + index + '"]')
  const edge = actions ? target?.getClientRects()[0] : target?.querySelector('.spotNumber')?.getBoundingClientRect()
  if (!sheet || !edge) return
  const top = sheet.getBoundingClientRect().top
  const occupied = sheet.querySelector('header')?.clientHeight ?? 0
  const available = sheet.clientHeight - occupied
  if (targetType === 'initial' && edge.bottom - top - occupied < available * .55) return
  sheet.scrollTop += edge.top - top - occupied - available * (actions ? .4 : .24)
}

export function InlineReview({ group, back, preview, link, conversation }: {
  link: ReviewLink; conversation: (visible: boolean) => void
  group: Group; back: () => void; preview: (value: LocalPreview) => void
}) {
  const { t } = useLanguage()
  const sheet = useRef<HTMLElement>(null)
  const [current, setCurrent] = useState(1)
  const { round, stale, working } = group
  const rows = [...round?.rows ?? []].sort((a, b) => a.start - b.start)
  const attach = useEffectEvent((id: string) => {
    if (rows[0]) link.select(id, rows[0].id)
  })
  const detach = useEffectEvent((id: string) => link.close(id))
  const roundId = round?.id
  useLayoutEffect(() => {
    if (!roundId) return
    reveal(sheet.current, 1, 'initial')
    attach(roundId)
    return () => detach(roundId)
  }, [roundId])
  useImperativeHandle(link.control, () => (batch: string, pin: string) => {
    if (roundId !== batch) return false
    const target = rows.findIndex(row => row.id === pin)
    if (target < 0) return false
    setCurrent(target + 1)
    link.select(batch, pin)
    conversation(false)
    reveal(sheet.current, target + 1)
    return true
  })
  if (!round) return null
  const { source } = round
  const total = rows.length
  const index = Math.min(current, total)
  const accepted = rows.filter(r => r.taken).length
  const count = working ? t('已返回 ', 'Received ') + rows.filter(r => !r.pending).length : t('已选 ', 'Selected ') + accepted
  const problem = stale ? t('底稿已变化，请返回正文重新核对。', 'The draft has changed. Check the manuscript again.') :
    group.unavailable ? t('请先撤销失效的建议。', 'Undo the outdated suggestions first.') :
    accepted && !group.preview && !working ? t('合并后正文为空或没有变化，请调整选择。', 'The result is empty or unchanged. Adjust your selection.') : group.notice

  function jump(to: number, actions = false) {
    if (!total) return
    const next = (to + total - 1) % total + 1
    setCurrent(next)
    link.select(round!.id, rows[next - 1].id, true)
    reveal(sheet.current, next, actions ? 'actions' : 'phrase')
  }

  return <>
    <section className="scroll manuscript inlineReview groupEdits" ref={sheet} aria-label={t('正文逐处审阅', 'Review edits')}>
      <header>
        <RevisionLegend author={t('总监建议', 'Director suggestions')} />
        {total > 0 && <div className="spotNav">
          {total > 1 && <Button aria-label={t('上一处建议', 'Previous suggestion')} title={t('上一处建议', 'Previous suggestion')} onClick={() => jump(index - 1)}>
            <Chevron direction="up" />
          </Button>}
          <Button title={t('定位当前建议', 'Locate suggestion')} onClick={() => jump(index)}>
            <span aria-live="polite">{index} / {total}</span>
          </Button>
          {total > 1 && <Button aria-label={t('下一处建议', 'Next suggestion')} title={t('下一处建议', 'Next suggestion')} onClick={() => jump(index + 1)}>
            <Chevron />
          </Button>}
        </div>}
      </header>
      <article>
        <span className="reviewChapterNumber">{t(`第 ${round.number} 章`, `Chapter ${round.number}`)}</span>
        <h2 className="chapterTitle">{chapterName(source.title, source.body)}</h2>
        {sections(source.body, rows).map(({ start, end, edits }) => {
          const parts: ReactNode[] = []
          let cursor = start
          for (const { row, index: n } of edits) {
            parts.push(source.body.slice(cursor, row.start),
              <span className="reviewPhrase" data-index={n} data-active={index === n} data-taken={!!row.taken} key={row.id}
                onClick={event => {
                  if ((event.target as Element).closest('button') || !window.getSelection()?.isCollapsed) return
                  setCurrent(n)
                  link.select(round.id, row.id, true)
                }}>
                <ReviewText before={row.text} after={row.reply?.text} pin={
                  <Button className="spotNumber" data-number={row.ordinal} aria-label={t(`转到第 ${row.ordinal} 处建议`, `Go to suggestion ${row.ordinal}`)}
                    onClick={() => jump(n, true)}><NumberPin generated>{row.ordinal}</NumberPin></Button>
                } />
              </span>)
            cursor = row.end
          }
          return <Fragment key={start}>
            <p className="reading">{parts}{source.body.slice(cursor, end)}</p>
            {edits.length > 0 && <ol className="spotChoices">
              {edits.map(({ row, index: n }) => <Choice key={row.id} group={group} body={source.body} row={row}
                index={n} active={n === index} select={() => { setCurrent(n); link.select(round.id, row.id) }} locate={() => jump(n)} />)}
            </ol>}
          </Fragment>
        })}
      </article>
    </section>
    <footer className="manualActions reviewFooter">
      {problem ? <small role="alert">{problem}</small> : <small aria-live="polite">{count} / {t(`${total} 处`, String(total))}</small>}
      <Button className="accent backToWriting" disabled={working} onClick={back}>{t('返回编辑', 'Back to editor')}</Button>
      <Button className="primary previewGroup" disabled={group.blocked || stale || !group.preview}
        onClick={() => group.preview && preview(group.preview)}>{t('预览已选', 'Preview selected edits')}</Button>
    </footer>
  </>
}
