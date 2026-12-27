import { ReferenceNames } from '../Inspiration/ReferenceNames'
import { Fragment } from 'react'
import { ArchiveFiles } from './ArchiveFiles'
import { files } from '../../stores/archives/attempts'
import { splitInspirations } from '../../stores/inspirations'
import { useLanguage } from '../../i18n'
import { MessageTime } from './MessageTime'
import { Button, NumberPin, Disclosure, Summary } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { readProgress } from '../../services/jobs'
import { reviewState } from '../../stores/reviewBook'
import { isDiscussion, reviewReceipts, spokenOriginal, type Reference, type SentBatch, type SentItem } from '../../stores/groupReceipts'
import type { Project } from '../../types/workspace'
import './sentNotes.css'

export type ReviewLink = {
  active?: { group: string; pin: string }
  control: RefObject<((group: string, pin: string) => boolean) | null>
  select: (group: string, pin: string, open?: boolean) => void
  close: (group: string) => void
}

type RecordGroup = { id: string; refs: Reference[]; live?: SentBatch }

// Place one author's request immediately before the corresponding conversation.
// The session cache supplies pending notes. Only IDs and timestamps go in long-lived receipts.
export function useSentTurns(project: Project, batches: SentBatch[]) {
  return useMemo(() => {
    const records = new Map<string, RecordGroup>()
    const messages = new Map(project.messages.map(message => [message.id, message]))
    for (const ref of reviewReceipts(project.id, batches)) {
      if (!messages.has(ref.message)) continue
      if (!records.has(ref.group)) records.set(ref.group, { id: ref.group, refs: [] })
      records.get(ref.group)!.refs.push(ref)
    }
    for (const live of batches) {
      if (live.project !== project.id) continue
      const entry = records.get(live.group)
      records.set(live.group, { id: live.group, refs: entry?.refs ?? [], live })
    }
    const anchors = new Map<string, RecordGroup>()
    const pending: RecordGroup[] = []
    for (const record of records.values()) {
      const first = record.refs[0]
      if (!first) pending.push(record)
      else anchors.set(first.question && messages.has(first.question) ? first.question : first.message, record)
    }
    return { anchors, pending }
  }, [project, batches])
}

function historyRows(project: Project, refs: Reference[], notes: Record<string, string | null>, t: ReturnType<typeof useLanguage>['t']) {
  const rows = new Map<string, SentItem>()
  for (const ref of refs) {
    const question = ref.question && project.messages.find(m => m.id === ref.question && m.author === 'author')
    const match = question && /^讨论选段 · 第 \d+ 章 · 第 (\d+) 处\n「([\s\S]*)」\n([\s\S]+)$/u.exec(question.text)
    const span = project.candidates.find(c => c.job_id === ref.job)?.span
    if (!match && !span) continue
    if (!rows.has(ref.pin)) rows.set(ref.pin, {
      id: ref.pin, ordinal: ref.ordinal ?? rows.size + 1, mode: match ? 'discuss' : 'edit',
      excerpt: match ? match[2] : span!.text, notes: [],
    })
    const note = notes[ref.job]
    rows.get(ref.pin)!.notes.push(match ? match[3] : note === null
      ? t('无法读取当时的意见', 'Could not load the original feedback.')
      : note ?? t('正在读取当时的意见…', 'Loading your feedback…'))
  }
  return [...rows.values()].sort((a, b) => a.ordinal - b.ordinal)
}

export function SentNotes({ project, record, link }: {
  project: Project; record: RecordGroup; link: ReviewLink
}) {
  const { t } = useLanguage()
  const { refs, id, live } = record
  const [expanded, toggle] = useState(!!live)
  const [picked, pick] = useState<string>()
  const [notes, store] = useState<Record<string, string | null>>({})
  const box = useRef<HTMLDivElement>(null)
  const current = link.active?.group === id ? link.active : undefined
  const [closedFor, collapse] = useState<ReviewLink['active']>()
  const visible = current ? current !== closedFor : expanded
  const spoken = live?.spoken ?? spokenOriginal(project.id, id)
  const selected = current?.pin ?? picked
  const rows = live?.items ?? historyRows(project, refs, notes, t)
  const latest = live?.items.find(item => item.id === selected)?.notes.length
  const active = useRef<HTMLButtonElement>(null)

  // Read only the jobs of this work and check the message link again before
  // rendering a saved instruction. Never replay an edit to rebuild its history.
  useEffect(() => {
    if (live || !visible) return
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      for (const ref of refs) {
        if (signal.aborted) return
        if (isDiscussion(ref)) continue
        let instruction: string | undefined
        try {
          const { job } = await readProgress(project.id, ref.job, 0, signal)
          if (job.scope === 'edit' && job.results.some(result => result.kind === 'message' && result.id === ref.message)) {
            instruction = job.edit_instruction ?? undefined
          }
        } catch { /* A missing task is not permission to infer a new instruction. */ }
        if (signal.aborted) return
        store(old => ({ ...old, [ref.job]: instruction || null }))
      }
    }
    void load()
    return () => controller.abort()
  }, [project.id, refs, live, visible])

  useLayoutEffect(() => {
    const target = active.current
    const thread = box.current?.closest('.thread')
    if (!current || !target || !thread) return
    const reveal = () => {
      const rect = target.getBoundingClientRect()
      const bounds = thread.getBoundingClientRect()
      if (target.parentElement && rect.height > 0) {
        const list = target.parentElement
        if (rect.top < list.getBoundingClientRect().top || rect.bottom > list.getBoundingClientRect().bottom) {
          list.scrollTop = target.offsetTop - Math.max(0, (list.clientHeight - rect.height) / 2)
        }
      }
      const item = target.getBoundingClientRect()
      if (item.top < bounds.top + 12 || item.bottom > bounds.bottom - 12) {
        thread.scrollTop += item.top - bounds.top - Math.max(12, (bounds.height - item.height) * .4)
      }
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(target)
    observer.observe(thread)
    reveal()
    return () => observer.disconnect()
  }, [current, latest, notes, visible])

  if (!rows.length) return null
  return <section className="sentNotes" aria-label={t('我发给总监的意见', 'My feedback for the director')}>
    <div className="sentHeading">
      <Button type="button" aria-expanded={visible} onClick={() => {
        collapse(visible ? current : undefined)
        toggle(!visible)
      }}>
        {t('我的意见', 'My feedback')} <small>{t(rows.length + ' 处', String(rows.length))}</small>{!current && <Chevron />}
      </Button>
      <MessageTime at={refs[0]?.startedAt} label={t('开始处理', 'Started')} />
      {visible && spoken && <Disclosure><Summary>{t('查看整段原话', 'View full request')}</Summary><p>{spoken}</p></Disclosure>}
    </div>
    {visible && <div ref={box} className="sentList scroll">
      {rows.map(row => {
        const linked = row.id === selected
        const discussion = !row.error && !row.attempts && refs.findLast(ref => ref.pin === row.id && isDiscussion(ref))
        const answer = discussion && project.messages.find(m => m.id === discussion.message && m.author === 'director')
        const state = reviewState(project, live, row, refs)
        const status = {
          answered: t('已回复', 'Answered'), ready: t('待采纳', 'To review'),
          chosen: t('已选 · 待写入', 'Selected · Not applied'), applied: t('已采纳', 'Applied'),
          kept: t('已保留原句', 'Original kept'), changed: t('待重新核对', 'Check again'),
          pending: t('待确认结果', 'Check result'), failed: t('待处理', 'Needs attention'),
        }[state]
        return <Fragment key={row.id}><Button type="button" className="sentNote" ref={linked ? active : undefined}
          data-status={state} data-active={linked} data-number={row.ordinal} data-mode={row.mode} aria-pressed={linked}
          onClick={() => {
            pick(row.id)
            if (!link.control.current?.(id, row.id) && current) link.select(id, row.id)
          }}>
          <NumberPin className="sentNumber">{row.ordinal}</NumberPin>
          <span className="sentText">
            <span className="sentLine"><span className="sentExcerpt">{row.mode === 'discuss' ? t('讨论', 'Discuss') : t('改写', 'Rewrite')} · {row.excerpt}</span><small className="sentStatus">{status}</small></span>
            {row.notes.map((note, i) => <span key={i} className={row.attempts ? 'sentAttempt' : 'sentInstruction'}>
              {i > 0 && <small>{t('重改 ', 'Retry ')}{i} · </small>}<SentInstruction note={note} />
              {linked && row.attempts?.[i]?.reply !== undefined && <span className="sentAnswer">
                {t('总监', 'Director')} · {row.attempts[i].reply || t('删除这段', 'Delete this passage')}
              </span>}
            </span>)}
            {linked && row.error && <small>{row.error}</small>}
            {linked && answer && <span className="sentAnswer">{t('总监', 'Director')} · {answer.text}</span>}
          </span>
        </Button>
        {linked && row.attempts?.map((entry, i) => <Fragment key={i}>
          <ArchiveFiles project={project.id} ids={files(entry.refs)} />
          <ArchiveFiles project={project.id} ids={files(entry.common_refs)} shared />
        </Fragment>)}
        </Fragment>
      })}
    </div>}
  </section>
}

function SentInstruction({ note }: { note: string }) {
  const { instruction, references } = splitInspirations(note)
  return <>{instruction}<ReferenceNames items={references} /></>
}
