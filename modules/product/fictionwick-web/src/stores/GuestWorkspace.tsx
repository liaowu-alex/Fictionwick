import { useLanguage } from '../i18n'
import { attachmentOnly, rememberFiles, stageFiles, uploadFiles, useFiles, type Item } from '../services/attachments'
import { Button, Dialog } from '../boardui'
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { signedAuthor } from '../pages/Access/authorSession'
import { AuthorWindow } from '../pages/Profile/Account'
import { chapterName } from '../components/Chapters/chapterName'
import { preview } from './opening/preview'
import {
  clearTrial, currentTrial, freshTrial, keepTrial, retainTrial, validPassage, type Trial,
} from './opening/trial'
import { readWorkspace } from '../services/workspaces'
import type { Book, Chapter, Project } from '../types/workspace'
import { explain, notes } from '../utils/requests'
import type { Delivery } from './delivery'
import { scoped } from './access'
import { tagNames } from './inspirations'
import { readReferences, useInspirationDraft, writeReferences } from './useInspirationDraft'
import { transferPins } from './passagePins'
import { abandonEntry, continueTrial, enterStudio, studioPath, type TrialPassage, type TrialGroup } from './entrance'
import { WorkspaceContext, type WorkspaceActions } from './workspace'

export interface GuestDesk {
  initialFiles: Item[]
  trial: Trial
  signed: boolean
  reply: string
  suggestion: string
  login: () => void
  restart: () => void
  keep: () => void
  setFull: (value: boolean) => void
  send: () => void
  changeChapter: (chapter: Chapter) => void
  setPassage: (passage?: TrialPassage) => void
  sendPassage: (passage: TrialPassage) => void
  keepOpinions: (opinions: Trial['opinions']) => void
  sendGroup: (group: TrialGroup) => void
  warn: (message: string) => void
}

type Intent = 'login' | 'shelf' | 'keep' | 'send' | 'passage' | TrialGroup
const revisionId = (trial: Trial) => 'trial-revision-' + trial.saveRequest

// These local identifiers belong to the editor only. The v1 UUID is reserved for
// an explicit, authenticated create. The server then supplies the chapter ID.
function localProject(trial: Trial, title: string, opening: string, stamp: string): Project | null {
  if (!trial.seed) return null
  const id = 'trial-' + trial.id
  const revision = revisionId(trial)
  const chapter = { id: id + '-chapter', title: trial.chapter?.title ?? chapterName('', opening), body: trial.chapter?.body ?? opening }
  return {
    id, title, idea: trial.seed, updated_at: stamp, goal: 10000, readonly: false,
    revision: { id: revision, project_id: id, parent_id: null, initial_placeholder: false,
      chapters: [chapter], paywall: { mode: 'free' }, memories: [], created_at: stamp },
    history: [revision], messages: [], decisions: [], plans: [], candidates: [], reports: [],
    sources: [], cards: [], permits: [], research: [], publications: [], observations: [], suggestions: [],
  }
}

function trialPreview(trial: Trial) {
  const tags = [...new Set(trial.initialIdeas?.flatMap(row => row.tags))]
  const noPrompt = trial.materialOnly || trial.seed === attachmentOnly
  const skills = trial.initialIdeas?.filter(row => row.skill) ?? []
  const seed = noPrompt ? '' : trial.seed
  // Older trials picked a Chinese sample for a mixed-language opening, even
  // in English. Rebuild that exact text so saved selections stay in place.
  const legacy = !trial.previewLanguage || (!trial.previewVersion && /\p{Script=Han}/u.test(seed))
  const scene = preview(seed, legacy ? 'legacy' : 'en', tags, skills.map(item => item.text))
  if (skills.length) {
    const names = skills.map(item => item.summary).join(' · ')
    scene.reply = 'You attached ' + names + ' to this sample. ' + scene.reply
  }
  if (tags.length) {
    const labels = tagNames(tags, true)
    const lead = 'Your direction comes first. The local sample uses ' + labels + ' as a guide. '
    return { ...scene, reply: lead + scene.reply }
  }
  return scene
}

function restoreTrial() {
  const trial = currentTrial() ?? freshTrial()
  if (trial.passage && !validPassage(trial.passage, trial.chapter?.body ?? trialPreview(trial).opening)) {
    delete trial.passage
  }
  return trial
}

export function GuestWorkspace({ children }: { children: ReactNode }) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [trial, setTrial] = useState(restoreTrial)
  const files = useFiles('guest-' + trial.id)
  const [initialFiles, keepFiles] = useState<Item[]>([])
  const [signed, sign] = useState(() => !!signedAuthor())
  const [books, setBooks] = useState<Book[]>([])
  const [pending, ask] = useState<Intent>()
  const [busy, wait] = useState(false)
  // Keep the outgoing surface visible, but don't accept edits in the guest
  // draft after it has been transferred to the signed-in workspace.
  const [leaving, transfer] = useTransition()
  const [delivery, setDelivery] = useState<Delivery>()
  const [error, warn] = useState('')
  const confirm = useRef<HTMLDialogElement>(null)
  const active = useRef(true)
  const lock = useRef(false)
  const looseSheet = useRef('')
  const [stamp] = useState(() => new Date().toISOString())
  const scene = useMemo(() => trial.seed && !trial.manual ? trialPreview(trial) : undefined, [trial])
  const project = localProject(trial, scene?.title ?? 'Untitled story', scene?.opening ?? '', stamp)
  const chapter = project?.revision.chapters[0]
  const reply = trial.materialOnly
    ? (initialFiles.length ? t('附件已暂存在本页，还没有识别内容。右边是独立的试写示例。', 'Attachments are in this tab. The sample does not use their contents.') : t('刷新后需要重新选择尚未上传的附件。右边是独立的试写示例。', 'Reselect any unsent attachments after a reload. The sample was written separately.')) : scene?.reply ?? (project ? t('手稿已放在第一章。接下来，主角最不愿让谁知道这件事？', 'I’ve put your draft in chapter one. Who mustn’t find out what happened?') : '')
  const suggestion = scene?.suggestion ?? (project ? t('从主角最想隐瞒的事写起。', 'Start with what the protagonist most wants to hide.') : '')

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  const recentError = '暂时无法读取最近作品。'
  const refresh = useCallback(async () => {
    const author = signedAuthor()
    if (!author || scoped) return
    try {
      const space = await readWorkspace()
      if (active.current && author === signedAuthor()) setBooks(space.books)
    } catch {
      if (active.current) warn(recentError)
    }
  }, [])
  useEffect(() => {
    if (signed && !busy) void refresh()
  }, [signed, busy, refresh])

  function update(next: Trial) {
    if (lock.current) return false
    setTrial(next)
    try {
      keepTrial(next)
      warn('')
      return true
    } catch {
      warn(t('当前标签页无法暂存，请先复制文字。', 'This tab can’t keep a draft. Copy your text first.'))
      return false
    }
  }

  const inspirations = useInspirationDraft(undefined, {
    items: trial.references ?? [], save: references => update({ ...trial, references }),
  })

  function startSheet(sheet: Chapter) {
    const seed = Array.from(sheet.body.trim()).slice(0, 80).join('')
    return { ...freshTrial(seed, trial.full), manual: true, chapter: sheet, follow: trial.follow, references: trial.references }
  }

  async function proceed(intent: Intent, next = trial) {
    if (lock.current || scoped || !active.current) return
    const saving = intent !== 'login' && intent !== 'shelf'
    if (saving && !chapter?.body.trim()) return warn(t('正文还是空的，请先写下第一章再保存作品。', 'Write something in chapter one before saving.'))
    const owner = signedAuthor()
    if (!owner) {
      ask(intent)
      return
    }
    ask(undefined)
    sign(true)
    if (next.owner && next.owner !== owner) return warn(t('登录状态已变化，请重新核对草稿。', 'Your sign-in changed. Check your draft again.'))
    if (!saving) {
      // Signing in alone never adopts a chapter or authorizes a request.
      if (!next.seed && next.chapter?.body.trim()) next = startSheet(next.chapter)
      if (next.seed) {
        if (!update({ ...next, owner })) return
      } else {
        try {
          enterStudio('studio', next.follow)
          if (next.references?.length) {
            const existing = readReferences()
            writeReferences(undefined, [...existing, ...next.references.filter(item => !existing.some(ref => ref.id === item.id))])
          }
          if (files.items.length) {
            stageFiles('', files.items)
            files.setFiles([])
          }
          if (currentTrial()) clearTrial()
        } catch {
          return warn(t('无法转存草稿，请先复制文字。', 'Couldn’t move the draft. Copy the text first.'))
        }
      }
      if (intent === 'shelf') transfer(() => navigate(studioPath + '?view=shelf'))
      else if (!next.seed) transfer(() => navigate(studioPath, { replace: true }))
      return
    }
    if (!project || !chapter) return
    const group = typeof intent === 'object' ? intent : undefined
    if (group && group.body !== chapter.body) return warn(t('底稿有变化，请重新核对待改处。', 'Your draft changed. Check your selections.'))
    const quote = next.passage
    if ((!quote && intent === 'passage') || (quote && !validPassage(quote, chapter.body))) {
      return warn(t('底稿有变化，请重新选择。', 'Your draft changed. Select the passage again.'))
    }
    const sending: Delivery | undefined = intent === 'send' ? {
      kind: 'chat', text: next.follow, references: next.references, at: new Date().toISOString(), state: 'saving',
    } : undefined
    setDelivery(sending)
    lock.current = true
    setTrial({ ...next, owner })
    wait(true)
    warn('')
    try {
      const savedChapter = await retainTrial(next, project.title, chapter.body)
      if (!active.current) return
      if (initialFiles.length) {
        const refs = await uploadFiles(next.id, initialFiles)
        if (!active.current || owner !== signedAuthor()) return
        rememberFiles(next.id, refs, 'trialAttachments')
      }
      if (files.items.length) {
        stageFiles(next.id, files.items)
        files.setFiles([])
      }
      transferPins(next.id, savedChapter)
      if (next.references?.length) writeReferences(next.id, next.references)
      if (next.initialIdeas?.length) notes(next.id).set('initialIdeas', JSON.stringify(next.initialIdeas))
      const message = next.full ? [next.seed, next.follow.trim()].filter(Boolean).join('\n\n') : next.follow || (intent === 'send' && files.items.length ? attachmentOnly : '')
      const path = quote || group
        ? continueTrial(next.id, reply, next.follow, false, false,
            quote && { ...quote, draftOnly: intent !== 'passage' }, group)
        : continueTrial(next.id, reply, message, next.full, intent === 'send', undefined, undefined, next.references)
      if (next.startedAt) notes(next.id).set('trialAt', next.startedAt)
      clearTrial()
      transfer(() => navigate(path, { replace: true }))
    } catch (reason) {
      abandonEntry()
      if (sending) setDelivery({ ...sending, state: 'failed', reason: t('作品保存未确认，消息尚未发送。', 'Save unconfirmed. Message not sent. ') + explain(reason) })
      else warn(explain(reason))
    } finally {
      lock.current = false
      wait(false)
    }
  }

  function restart() {
    if (lock.current) return
    if (project || files.items.length || trial.references?.length || trial.follow.trim() || trial.chapter?.body.trim()) return confirm.current?.showModal()
    document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus()
  }

  function setPassage(passage?: TrialPassage) {
    if (passage && (!chapter || !validPassage(passage, chapter.body))) return
    update({ ...trial, passage })
  }

  function chapterDraft(next: Chapter) {
    if (chapter && chapter.id !== next.id) return
    if (chapter && chapter.title === next.title && chapter.body === next.body) return trial
    return { ...trial, original: trial.original ?? chapter, chapter: next, saveRequest: crypto.randomUUID(), passage: undefined }
  }

  function send() {
    const seed = trial.follow.trim() || (files.items.length || trial.references?.length ? attachmentOnly : '')
    if (!seed || trial.passage || lock.current) return
    if (project) return void proceed('send')
    const next = freshTrial(seed, trial.full)
    if (trial.references?.length) {
      next.initialIdeas = trial.references
      // A free opening is a preview. Keep delegated skills visible until the author confirms the task.
      if (trial.full) next.references = trial.references.filter(item => item.skill)
    }
    else if (!trial.follow.trim()) next.materialOnly = true
    if (trial.chapter?.body.trim()) {
      next.chapter = trial.chapter
      next.manual = true
    }
    if (update(next)) {
      keepFiles(files.items)
      files.setFiles([])
    }
  }

  const guest: GuestDesk = {
    trial, initialFiles, signed, reply, suggestion, warn, restart, setPassage, send,
    changeChapter(chapter) {
      const next = chapterDraft(chapter)
      if (next) update(next)
    },
    login: () => void proceed('login'), keep: () => void proceed('keep'),
    keepOpinions: opinions => {
      if (JSON.stringify(opinions) !== JSON.stringify(trial.opinions) || trial.passage) {
        update({ ...trial, passage: undefined, opinions })
      }
    },
    sendGroup: group => void proceed(group),
    setFull: full => update({ ...trial, full }),
    sendPassage(passage) {
      if (!chapter || !validPassage(passage, chapter.body)) return warn(t('底稿有变化，请重新选择。', 'Your draft changed. Select the passage again.'))
      const next = { ...trial, passage }
      if (update(next)) void proceed('passage', next)
    },
  }

  const value: WorkspaceActions = {
    guest, files, inspirations, busy: busy || leaving, refresh, looseSheet, delivery, dismissDelivery: remove => {
      if (remove) {
        files.setFiles([])
        if (delivery?.references) inspirations.clear(delivery.references)
      }
      setDelivery(undefined)
    }, draft: trial.follow, edit: follow => update({ ...trial, follow }),
    data: { books, project, version: 0, config_version: 0, models: [], active_job_id: null },
    open(id, shelf) {
      if (lock.current) return
      if (shelf) return void proceed('shelf')
      if (!id) return restart()
      if (signedAuthor() && books.some(book => book.id === id)) navigate(studioPath + '?project_id=' + encodeURIComponent(id))
    },
    async save(change, onSaved) {
      if (change.kind !== 'save_chapter' || lock.current) return false
      const sheet = change.chapter
      if (!sheet.body.trim()) {
        warn(t('请先写下正文，再保存手稿。', 'Write something before saving the draft.'))
        return false
      }
      const next = project ? chapterDraft(sheet) : startSheet(sheet)
      if (!next || !update(next)) return false
      await onSaved?.(revisionId(next))
      return true
    },
    openingText: '', receipt: '', receiveTrialPassage: () => undefined,
    run: async () => false, openBatch: async () => {}, methods: async () => undefined,
    saveSource: async () => undefined, saveFeedback: async () => undefined,
  }

  return <WorkspaceContext.Provider key={trial.id} value={value}>
    {error && <div className="notice" role="alert">{error === recentError ? t(recentError, 'Couldn’t load your recent stories.') : error} <Button onClick={() => warn('')}>{t('关闭', 'Close')}</Button></div>}
    {busy && <div className="notice" role="status">{t('正在保存作品…', 'Saving story…')}</div>}
    {children}
    <Dialog ref={confirm} className="railRestart" aria-labelledby="restart-heading">
      <h2 id="restart-heading">{t('开始写新故事？', 'Start a new story?')}</h2>
      <p>{project ? t('重新开始会清除本页暂存的正文和待发文字。','Starting over clears the draft and unsent messages in this tab. ') : t('重新开始会清除本页暂存的草稿。','Starting over clears the draft in this tab.')}{project && t('想留下这篇，可以先保存作品。', 'Save this story first if you’d like to keep it.')}</p>
      <div>
        <Button onClick={() => confirm.current?.close()}>{t('取消', 'Cancel')}</Button>
        <Button className="discard" onClick={() => {
          confirm.current?.close()
          files.setFiles([])
          keepFiles([])
          if (update(freshTrial()) && signedAuthor()) transfer(() => navigate(studioPath, { replace: true }))
        }}>{t('清除并新写', 'Clear and start over')}</Button>
        {project && <Button className="primary" onClick={() => {
          confirm.current?.close()
          guest.keep()
        }}>{t('保存作品', 'Save story')}</Button>}
      </div>
    </Dialog>
    {pending && <AuthorWindow shelf={pending === 'shelf'} close={() => ask(undefined)} enter={() => void proceed(pending)} />}
  </WorkspaceContext.Provider>
}
