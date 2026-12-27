import { useLanguage } from '../../i18n'
import { Button, Input } from '../../boardui'
import { useState } from 'react'
import { RiCheckLine, RiEdit2Line, RiFlag2Line, RiQuillPenLine } from '@remixicon/react'
import { draftsFor } from '../../stores/drafts'
import { useWorkspace } from '../../stores/workspace'
import type { Milestone, Project, Revision } from '../../types/workspace'
import { explain } from '../../utils/requests'
import './versionTools.css'

const stageNames = (t: ReturnType<typeof useLanguage>['t']) => ({ draft: t('完整初稿', 'First draft'), edit: t('修改稿', 'Revision'), final: t('定稿', 'Final') })
type Stage = Milestone['stage']
type Action = Stage | 'chapter' | 'book'
export function markName(mark: Milestone, t: ReturnType<typeof useLanguage>['t']) {
  return stageNames(t)[mark.stage] + (mark.name ? ' · ' + mark.name : '')
}

export function VersionTools({ project, revision, blocked = false, chapter, restored }: {
  project: Project; revision: Revision; blocked?: boolean; chapter?: string; restored?: () => void
}) {
  const { t } = useLanguage()
  const labels = stageNames(t)
  const { busy, save } = useWorkspace()
  const [action, choose] = useState<Action>()
  const [pending, wait] = useState(false)
  const [error, warn] = useState('')
  const marks = project.milestones ?? []
  const current = revision.id === project.revision.id
  const stage = action === 'draft' || action === 'edit' || action === 'final' ? action : undefined
  const has = (key: Stage) => marks.find(m => m.stage === key && m.revision_id === revision.id)
  const active = stage && has(stage)
  const previous = stage && stage !== 'edit' && marks.find(m => m.stage === stage)
  const version = t(`第 ${(project.history.indexOf(revision.id) + 1)} 版`, `Version ${(project.history.indexOf(revision.id) + 1)}`)
  const savedText = revision.chapters.some(c => c.body.trim())
  const complete = savedText && revision.chapters.every(c => c.body.trim())
  const locked = pending || busy || blocked
  const chapterOnly = action === 'chapter'
  const target = chapterOnly ? t('本章', 'Chapter') : t('整篇', 'Full story')
  const cancel = () => { choose(undefined); warn('') }
  function prompt(key: Action) { choose(key); warn('') }
  async function apply(name = '', remove = false) {
    if (locked || !action || (chapterOnly && !chapter)) return
    wait(true)
    warn('')
    try {
      const drafts = await draftsFor(project.id)
      if (drafts.unavailable || drafts.copies.length) {
        warn(t('请先回到正文核对未保存的内容。', 'Check your unsaved edits in the manuscript first.'))
        return
      }
      const done = stage
        ? await save({ kind: 'milestone', revision_id: revision.id, stage, name, remove })
        : await save({ kind: 'restore', revision_id: revision.id, chapter_id: chapterOnly ? chapter : undefined })
      if (done) {
        cancel()
        if (!stage) restored?.()
      }
    } catch (err) {
      warn(explain(err))
    } finally {
      wait(false)
    }
  }
  const verb = stage === 'edit' ? t('保存修改稿', 'Save revision') : stage
    ? t('确认' + (active ? '取消' : previous ? '更换' : '') + labels[stage], active ? 'Remove label' : 'Confirm label')
    : t('确认恢复' + target, chapterOnly ? 'Restore chapter' : 'Restore story')
  return <div className="versionTools">
    {!action ? <>
      <div className="row versionCommands">
        {savedText && <>
          <Button disabled={locked || !complete} onClick={() => prompt('draft')}>
            {has('draft') ? <RiCheckLine /> : <RiQuillPenLine />}{has('draft') ? t('取消初稿标记', 'Unmark first draft') : t('标为完整初稿', 'Mark as first draft')}
          </Button>
          <Button disabled={locked} onClick={() => prompt('edit')}>
            <RiEdit2Line />{has('edit') ? t('修改稿改名', 'Rename revision') : t('命名修改稿', 'Name revision')}
          </Button>
          <Button disabled={locked || !complete} onClick={() => prompt('final')}>
            {has('final') ? <RiCheckLine /> : <RiFlag2Line />}{has('final') ? t('取消定稿', 'Unmark final') : t('标为定稿', 'Mark as final')}
          </Button>
        </>}
        {!current && restored && <>
          {chapter && <Button disabled={locked} onClick={() => prompt('chapter')}>{t('恢复本章', 'Restore chapter')}</Button>}
          <Button disabled={locked} onClick={() => prompt('book')}>{t('恢复整篇', 'Restore all')}</Button>
        </>}
      </div>
      {savedText && !complete && <small>{t('写完所有章节后，才可标为完整初稿或定稿。', 'Finish all chapters before marking a first or final draft.')}</small>}
    </> : <form className="versionQuestion" onSubmit={event => {
      event.preventDefault()
      const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
      if (stage === 'edit' && !name) return warn(t('请给这份修改稿取个名字。', 'Name this revision.'))
      void apply(name, !!active && stage !== 'edit')
    }} onKeyDown={event => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.stopPropagation()
        if (!pending) cancel()
      }
    }}>
      {stage === 'edit' ? <label>{t(`给${version}的修改稿命名`, `Name the revision for ${version}`)}
        <Input name="name" maxLength={60} autoFocus required disabled={locked} defaultValue={active?.name}
          aria-label={t('修改稿名称', 'Revision name')} placeholder={t('例如，调整了结尾的节奏', 'For example, tightened the ending')} />
      </label> : stage ? <>
        <p>{active ? t('取消' + version + '的' + labels[stage] + '标记？',
          'Remove the “' + labels[stage] + '” label from ' + version + '?') : previous ?
          t('将' + labels[stage] + '从第 ' + (project.history.indexOf(previous.revision_id) + 1) + ' 版换为' + version + '？',
            'Move “' + labels[stage] + '” from version ' + (project.history.indexOf(previous.revision_id) + 1) + ' to ' + version + '?')
          : t('确认将' + version + '整篇标为' + labels[stage] + '？', 'Mark ' + version + ' as “' + labels[stage] + '”?')}</p>
        <small>{stage === 'final' ? t('保留所有稿件，不会自动发布或更改已发布的记录。', 'All drafts are kept. This will not publish or change publication records.') :
          t('保留所有版本，之后的改动会另外保存。', 'All versions are kept. Later edits create a new version.')}</small>
      </> : <>
        <p>{t(`从${version}恢复${target}？`, `Restore ${chapterOnly ? 'this chapter' : 'the entire story'} from ${version}?`)}</p>
        <small>{chapterOnly ? t('只恢复本章的标题、文字和相关记忆。其他章节不变。', 'Only this chapter’s title, text and related memory will be restored.') :
          t('恢复全部章节、原有顺序、故事记忆和收费分界。', 'Restore all chapters in their original order, story memory and paywall.')}{t('现稿保留在版本记录里。', ' The current draft stays in version history.')}</small>
      </>}
      <div className="row">
        <Button type="submit" className="primary" disabled={locked}>{pending ? t('正在保存…', 'Saving…') : verb}</Button>
        <Button type="button" disabled={pending} onClick={cancel}>{t('取消', 'Cancel')}</Button>
        {stage === 'edit' && active && <Button type="button" disabled={locked} onClick={() => void apply('', true)}>
          {t('移除修改稿标记', 'Remove revision label')}
        </Button>}
      </div>
    </form>}
    {error && <small role="alert">{error}</small>}
  </div>
}
