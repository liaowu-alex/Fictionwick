import { useLanguage } from '../../i18n'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { Chapter, Span } from '../../types/workspace'
import type { Pin } from '../../stores/passagePins'
import type { Draft } from '../../hooks/useDraft'
import { viewOffset } from './passage'
import { intersect, typingChange, translatePlace, type Replacement } from './replacements'
import './pending.css'

export type LocalPreview = {
  chapter: Chapter
  result: Chapter
  ranges?: Replacement[]
  group?: { ids: string[]; revision: string }
}


type Mode = 'edit' | 'discuss'

export function usePendingEdits(projectId: string, revision: string, chapter: Chapter, guest: boolean, draft: Draft, wholeChapter?: number) {
  const { t } = useLanguage()
  const storageWarning = t('标记只保留在本页，请检查浏览器存储。', 'Marks are available in this tab only. Check browser storage.')
  const { pinSession, setMarkNotice } = draft
  const dirty = draft.edits.some(edit => edit.chapter.id === chapter.id)
  const channel = useMemo(() => pinSession(projectId, chapter.id, guest), [pinSession, projectId, chapter.id, guest])
  const { storage, update } = channel
  const snapshot = useSyncExternalStore(channel.subscribe, channel.read)
  const { pins, localBody } = snapshot
  const [verified, setVerified] = useState<{ body: string; signature?: string }>()
  const [message, say] = useState('')
  const body = chapter.body

  useEffect(() => {
    let active = true
    if (wholeChapter && !pins.length) return
    channel.digest(body).then(signature => {
      if (active) setVerified({ body, signature })
    })
    return () => { active = false }
  }, [body, channel, wholeChapter, pins.length])
  useEffect(() => {
    if (!message) return
    const id = window.setTimeout(() => say(''), 3800)
    return () => window.clearTimeout(id)
  }, [message])

  const ready = verified?.body === body
  const signature = ready ? verified.signature : undefined
  const valid = useMemo(() => pins.filter(pin => pin.end <= body.length &&
    (localBody === body || (pin.signature ? pin.signature === signature : !dirty && pin.revision === revision))).sort((a, b) => a.start - b.start),
    [pins, signature, dirty, revision, body, localBody])

  function save(next: Pin[], notice = '') {
    try {
      storage.write(next)
      update({ pins: next })
      say(notice)
      return true
    } catch {
      say(t('未能保存标记，请检查浏览器存储。', 'Could not save marks. Check browser storage.'))
      return false
    }
  }
  function adjust(id: string, mode?: Mode | 'auto', span?: Span) {
    if (!ready || (span && (span.revision_id !== revision || span.chapter_id !== chapter.id ||
      body.slice(span.start, span.end) !== span.text))) return false
    const prev = valid.find(pin => pin.id === id)
    const start = span?.start ?? prev?.start, end = span?.end ?? prev?.end
    if (start === undefined || end === undefined) return false
    if (valid.some(pin => pin.id !== id && intersect(pin, { start, end }))) {
      say(t('选区有重叠，请缩小范围，或先移除原来的标记。', 'Overlapping selection. Shorten it or remove the existing mark first.'))
      return false
    }
    if (dirty && !signature) { say(t('请先保存本章再标记。', 'Save this chapter before marking it.')); return false }
    const automatic = mode === undefined ? prev?.automatic : mode === 'auto'
    const resolved: Mode = mode === 'auto' ? 'discuss' : mode ?? prev?.mode ?? 'edit'
    const pin = { id, mode: resolved, automatic, revision, signature, start, end }
    return save([...valid.filter(p => p.id !== id), pin].sort((a, b) => a.start - b.start))
  }
  function mark(span: Span, mode: Mode | 'auto') {
    const pinned = valid.find(p => p.start === span.start && p.end === span.end)
    if (pinned && mode === 'auto') return pinned.id
    const id = pinned?.id ?? crypto.randomUUID()
    if (adjust(id, mode, span)) return id
  }
  function resolve(ids: string[], sent: {id: string; mode: Mode}[] = []) {
    if (!ids.length && !sent.length) return
    save(pins.filter(pin => !ids.includes(pin.id)).map(pin => {
      const item = sent.find(row => row.id === pin.id)
      return item ? { ...pin, mode: item.mode, automatic: false } : pin
    }))
  }
  function typing(next: string, caret: number) {
    if (!valid.length || next === body) return
    const change = typingChange(body.replace(/\r\n?/g, '\n'), next, caret)
    const moved = valid.flatMap(pin => {
      const place = { start: viewOffset(body, pin.start), end: viewOffset(body, pin.end) }
      const result = translatePlace(place, [change])
      return result ? [{ ...pin, ...result }] : []
    })
    if (moved.length < valid.length) {
      const notice = t('你已改动标记里的文字，已移除相应标记。', 'Marks on edited text were removed.')
      say(notice)
      if (wholeChapter) {
        const removed = valid.length - moved.length
        setMarkNotice(t(`第 ${wholeChapter} 章有 ${removed} 处标记因原文改动而移除，对应意见不会发送。`,
          `Chapter ${wholeChapter}: ${removed} ${removed === 1 ? 'mark was' : 'marks were'} removed from edited text. Related notes won’t be sent.`))
      }
    }
    void channel.move(moved, next, revision).catch(() => {
      say(storageWarning)
      setMarkNotice(storageWarning)
    })
  }
  function finish(edits: Replacement[], digest?: string) {
    const next = valid.flatMap(pin => {
      const moved = translatePlace(pin, edits)
      return moved && digest ? [{ ...pin, ...moved, signature: digest }] : []
    })
    save(next, t('已写入正文，可在版本记录中回看。', 'Saved to the manuscript. See version history for details.'))
  }
  const checking = !!pins.length && !ready && localBody !== body
  return { valid, resolve, adjust, mark, typing, message, ready, checking, finish }
}
