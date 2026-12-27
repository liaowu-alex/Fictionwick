import { archiveSync, records, saveArchive } from '../../stores/archives'
import { useEffect, useMemo, useRef, useState } from 'react'
import { activeAccess, scoped, type Access } from '../../stores/access'
import type { Plan, Project } from '../../types/workspace'
import { notes } from '../../utils/requests'
import { useReadingSize } from './ReadingSize'
import { noteVault, NoteConflict } from './noteVault'

export const localScope = archiveSync ? '保存的笔记归入本作，其他设备登录后可继续编辑。' : scoped ? '笔记加密保存在本机，使用同一账号和验证值可在此浏览器找回。' : '笔记保存在本机，演示账号共用。'
export const directory = 'directory'
export const writing = 'new-note'

type Reference = { id: string; title: string; text: string }
type Note = Reference & { source?: string }
type Section = { label: string; lines: string[] }
export type Page = { label: string; sections: Section[] }
export type Outcome = Note & { pages?: Page[]; original?: string; status: string; stale: boolean }

function contents(plan: Plan): Page[] {
  const pay = plan.paywall
  const charge = pay.mode === 'free' ? '全篇免费' : pay.first_paid
    ? '第 ' + pay.first_paid + ' 章开始收费' : '跟随免费末章划分'
  const styles = plan.styles.map(style => {
    const selected = plan.style_ids.includes(style.id)
    const choice = plan.recommendations.findLast(r => r.style_id === style.id)
    const label = style.name + (selected ? ' · 已选' : choice ? ' · 总监推荐' : '')
    const lines = [style.sample, style.reason]
    if (choice && choice.reason !== style.reason) lines.push(choice.reason)
    return { label, lines }
  })
  if (plan.custom_style) styles.push({ label: '自定文风', lines: [plan.custom_style] })
  return [
    { label: '故事构思', sections: [
      { label: '核心冲突', lines: [plan.conflict] },
      { label: '人物', lines: plan.characters },
      { label: '关键选择', lines: plan.choices },
      { label: '情绪变化', lines: [plan.emotion.join(' → ')] },
      { label: '伏笔', lines: plan.foreshadowing },
      { label: '结局', lines: [plan.ending] },
      { label: '收费建议', lines: [charge, pay.promise || '', pay.payoff || ''] },
    ] },
    { label: '章节安排', sections: plan.outline.map((chapter, i) => ({
      label: '第 ' + (i + 1) + ' 章　' + chapter.title,
      lines: [chapter.goal, chapter.turn, chapter.bridge || ''],
    })) },
    { label: '文风试写', sections: styles },
  ].filter(page => page.sections.length)
}

function planFile(plan: Plan, index: number): Outcome {
  const pages = contents(plan)
  const text = pages.map(page => page.sections.map(section =>
    [section.label, ...section.lines].filter(Boolean).join('\n')).join('\n\n')).join('\n\n')
  return {
    id: 'plan:' + plan.id, original: plan.id, text, pages, title: '完整构思 · 第 ' + (index + 1) + ' 份',
    status: plan.stale ? '待复核' : plan.confirmed ? '已确认' : '待确认',
    stale: !!plan.stale,
  }
}

const key = 'outcomes.v1'
function readNotes(value: string): Note[] {
  const entries: unknown = JSON.parse(value)
  if (!Array.isArray(entries) || entries.some(entry => !entry ||
    typeof entry.id !== 'string' || !entry.id.startsWith('note:') ||
    typeof entry.title !== 'string' || typeof entry.text !== 'string' ||
    (entry.source !== undefined && typeof entry.source !== 'string'))) throw new Error('笔记格式有误')
  return entries
}
const readError = '暂时读不到笔记。请检查浏览器存储，再刷新页面。'
interface Notebook {
  book?: string; owner?: Access; saved: Note[]; selected: string | null; error: string
  status: 'ready' | 'loading' | 'saving' | 'unavailable'; revision: string | null
}
function load(book?: string, owner?: Access): Notebook {
  const initial: Notebook = { book, owner, saved: [], selected: null, error: '', status: 'ready', revision: null }
  if (!book) return initial
  if (archiveSync) {
    // A studio note carries its title and optional outline link in the text.
    // Plain notes from other clients remain readable without conversion.
    const saved = records('notes', book).map(({ id, value }): Note => {
      if (id.startsWith('note:') && value.text.startsWith('{')) {
        try {
          const note = readNotes('[' + value.text + ']')[0]
          if (note.id === id) return note
        } catch { /* Plain text may also begin with a brace. */ }
      }
      return { id, title: Array.from(value.text.trim()).slice(0, 22).join('') || '创作笔记', text: value.text }
    })
    return { ...initial, saved }
  }
  if (scoped) return owner?.vault ? { ...initial, status: 'loading' } :
    { ...initial, status: 'unavailable', error: readError }
  try {
    return { ...initial, saved: readNotes(notes(book).get(key) || '[]') }
  } catch { return { ...initial, status: 'unavailable', error: readError } }
}

export function useOutcomes(project: Project | null, opening?: string) {
  const reader = useReadingSize()
  const book = project?.id
  const owner = scoped ? activeAccess() : undefined
  const [state, update] = useState(() => load(book, owner))
  const writingNow = useRef(false)
  // Switching files in the right-hand pane must not discard a note in progress.
  const [edits, change] = useState<Record<string, Note>>({})
  if (book !== state.book || owner !== state.owner) {
    update(load(book, owner))
    change({})
  }
  useEffect(() => {
    if (archiveSync || !owner?.vault || !book) return
    let cancelled = false
    async function restore(access: Access, id: string) {
      try {
        const vault = await noteVault(access, id)
        const { revision, value } = await vault.read()
        const restored = readNotes(value)
        if (!cancelled && activeAccess() === access) {
          update(old => old.owner !== access || old.book !== id ? old :
            { ...old, revision, saved: restored, status: 'ready' })
        }
      } catch {
        if (!cancelled && activeAccess() === access) {
          update(old => old.owner !== access || old.book !== id ? old :
            { ...old, status: 'unavailable', error: readError })
        }
      }
    }
    void restore(owner, book)
    return () => { cancelled = true }
  }, [book, owner])
  const loading = state.status === 'loading'
  const saving = state.status === 'saving'
  const blocked = loading || state.status === 'unavailable'
  const { saved, selected, error } = state
  const items = useMemo(() => {
    const plans = project?.plans.map(planFile).reverse() ?? []
    const entries = saved.map((entry): Outcome => {
      const stale = !!entry.source && !plans.some(file => entry.source === file.original && !file.stale)
      return { ...entry, stale, status: stale ? '待复核' : entry.source ? '构思副本' : '笔记' }
    })
    const start: Outcome[] = opening ? [{
      id: 'opening', title: 'Opening · Director’s notes', text: opening, status: '开篇', stale: false,
    }] : []
    return [...plans, ...entries, ...start]
  }, [project, saved, opening])
  const references: Reference[] = items.filter(file => !file.stale)
    .map(({ id, title, text }) => ({ id, title, text }))

  const select = (id: string | null) => update(old => ({ ...old, selected: id }))
  function open(id = directory) { select(id) }
  function edit(id: string, note?: Note) {
    change(old => {
      const next = { ...old }
      if (note) next[id] = note
      else delete next[id]
      return next
    })
  }
  async function store(entry: Note) {
    if (!book || saving || writingNow.current) return false
    if (blocked) { if (!selected) open(); return false }
    writingNow.current = true
    try {
      let revision = state.revision
      const latest = scoped ? saved : readNotes(notes(book).get(key) || '[]')
      const current = latest.find(note => note.id === entry.id)
      const before = saved.find(note => note.id === entry.id)
      if (current?.text !== before?.text || current?.title !== before?.title) throw new NoteConflict()
      const next = [entry, ...latest.filter(note => note.id !== entry.id)]
      if (scoped) {
        if (!owner || activeAccess() !== owner) return false
        update(old => old.book !== book || old.owner !== owner ? old :
          { ...old, status: 'saving', error: '' })
        if (archiveSync && project) {
          const text = entry.id.startsWith('note:') ? JSON.stringify(entry) : entry.text
          if (!await saveArchive('notes', { revision_id: project.revision.id, text }, entry.id, book)) throw new NoteConflict()
        } else {
          const vault = await noteVault(owner, book)
          revision = await vault.save(revision, JSON.stringify(next))
        }
        if (activeAccess() !== owner) return false
      } else notes(book).set(key, JSON.stringify(next))
      update(old => old.book !== book || old.owner !== owner ? old : { ...old, revision, saved: next,
        status: 'ready', selected: old.selected === selected ? entry.id : old.selected, error: '' })
      return true
    } catch (reason) {
      const warning = archiveSync ? '笔记未同步。请核对存档后重试。' : reason instanceof NoteConflict ? '笔记已在其他页面修改，请先复制改动，再刷新核对。' :
        '未能保存笔记。请先复制内容，再检查浏览器存储。'
      update(old => old.book !== book || old.owner !== owner ? old :
        { ...old, status: 'ready', selected: old.selected ?? directory, error: warning })
      return false
    } finally { writingNow.current = false }
  }
  function hasReply(id: string) { return saved.some(entry => entry.id === 'note:' + id) }
  async function saveReply(id: string, text: string, title?: string) {
    if (hasReply(id)) { open('note:' + id); return true }
    if (!text.trim()) return false
    const first = text.trim().split(/[。？！\n]/u)[0]
    const name = title?.trim() || Array.from(first).slice(0, 22).join('') || '创作笔记'
    return store({ id: 'note:' + id, title: name, text })
  }
  return {
    ...reader, count: items.length, items, references, selected, open, store, error, book, edits, edit,
    loading, saving, blocked,
    current: items.find(item => item.id === selected),
    openPlan: (id: string) => open('plan:' + id), close: () => select(null), saveReply, hasReply,
  }
}

export type Outcomes = ReturnType<typeof useOutcomes>
