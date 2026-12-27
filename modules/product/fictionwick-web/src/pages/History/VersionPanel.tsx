import { useLanguage } from '../../i18n'
import { Button, Select, Disclosure, Summary } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useEffect, useMemo, useState } from 'react'
import { revisionParts, type RevisionPart } from '../../components/Manuscript/revisionDiff'
import {
  RiArrowLeftLine, RiBook2Line, RiDownloadLine,
  RiFileHistoryLine, RiFileTextLine, RiFlag2Line, RiSplitCellsHorizontal,
} from '@remixicon/react'
import { useWorkspace } from '../../stores/workspace'
import { readWorkspace } from '../../services/workspaces'
import type { Project, Revision } from '../../types/workspace'
import { download, export_work } from '../../utils/files'
import { explain } from '../../utils/requests'
import { lengthOf } from '../../utils/text'
import { markName, VersionTools } from './VersionTools'
import './versionPanel.css'

type Props = { project: Project; chapter: string; blocked: boolean; close: () => void }

function metadata(project: Project, revision: Revision, t: ReturnType<typeof useLanguage>['t']) {
  const date = new Date(revision.created_at).toLocaleString(t('zh-CN', 'en'), { dateStyle: 'medium', timeStyle: 'short' })
  return [t(`第 ${(project.history.indexOf(revision.id) + 1)} 版`, `Version ${(project.history.indexOf(revision.id) + 1)}`), revision.chapters.length + t(' 章', revision.chapters.length === 1 ? ' chapter' : ' chapters'),
    lengthOf(revision.chapters).toLocaleString(t('zh-CN', 'en')) + t(' 字', ' chars'), date].join(' · ')
}

function Export({ project, revision }: { project: Project; revision: Revision }) {
  const { t } = useLanguage()
  const { guest } = useWorkspace()
  const [pending, wait] = useState(false)
  const [error, warn] = useState('')
  async function save() {
    wait(true)
    warn('')
    try {
      if (guest) {
        await download(project.title, export_work(revision))
        return
      }
      const id = revision.id === project.revision.id ? undefined : revision.id
      const stored = (await readWorkspace(project.id, id)).project!.revision
      if (stored.id !== revision.id) throw new Error(t('稿件有更新，请核对后再导出。', 'The draft changed. Check it again before exporting.'))
      await download(project.title + t(` · 第${project.history.indexOf(stored.id) + 1}版`, ` · v${project.history.indexOf(stored.id) + 1}`), export_work(stored))
    } catch (err) {
      warn(explain(err))
    } finally {
      wait(false)
    }
  }
  return <>
    <Button disabled={pending || !revision.chapters.some(c => c.body.trim())} onClick={save}>
      <RiDownloadLine />{pending ? t('正在导出…', 'Exporting…') : t('导出 TXT', 'Export TXT')}
    </Button>
    {error && <small className="versionMeta" role="alert">{error}</small>}
  </>
}

function VersionList({ project, chapter, blocked, close, select }: Props & { select: (id: string) => void }) {
  const { t } = useLanguage()
  const { guest, busy } = useWorkspace()
  const { revision, history, milestones = [] } = project
  const marks = milestones.filter(m => m.revision_id === revision.id)
  const previous = history.slice(0, -1).reverse()
  const saved = new Set(milestones.map(m => m.revision_id))
  const marked = previous.filter(id => saved.has(id))
  const other = previous.filter(id => !saved.has(id))
  const excerpt = revision.chapters.find(c => c.id === chapter && c.body.trim()) ??
    revision.chapters.find(c => c.body.trim())
  function entry(id: string) {
    const labels = milestones.filter(m => m.revision_id === id)
    const name = labels.map(m => markName(m, t)).join(' · ')
    const Icon = labels.some(m => m.stage === 'final') ? RiFlag2Line : name ? RiBook2Line : RiFileTextLine
    const version = t(`第 ${(history.indexOf(id) + 1)} 版`, `Version ${(history.indexOf(id) + 1)}`)
    return <Button className="versionRow" key={id} onClick={() => select(id)} title={name || version}>
      <Icon /><span>
        <span className="cut">{name || version}</span>
        {name && <small>{version}</small>}
      </span>
      {!name && <small>{t('查看原稿', 'View original')}</small>}<Chevron direction="right" />
    </Button>
  }
  return <div className="versionPaper">
    <div className="versionHead"><h2>{t('当前稿', 'Current draft')}</h2><Export project={project} revision={revision} /></div>
    <small className="versionMeta">{guest
      ? t('本页暂存 · ', 'Saved in this tab · ') + lengthOf(revision.chapters).toLocaleString(t('zh-CN', 'en')) + t(' 字', ' chars')
      : metadata(project, revision, t)}</small>
    {excerpt && <p className="versionIntro">{Array.from(excerpt.body.trim()).slice(0, 360).join('')}</p>}
    {guest ? <>
      <p className="versionMeta">{t('保存作品后，可以标记初稿、修改稿和定稿，随时回来对照。', 'Save your story to label and compare drafts, revisions and final versions.')}</p>
      <Button className="accent" disabled={busy || !excerpt} onClick={guest.keep}>
        <RiFileHistoryLine />{guest.trial.full && !guest.trial.passage ? t('核对委托', 'Review delegation') : t('保存作品', 'Save story')}
      </Button>
    </> : <><VersionTools project={project} revision={revision} blocked={blocked} key={revision.id} />
    <h3 className="versionLegend">{t('重要版本', 'Milestones')}</h3>
    {marks.length > 0 && <Button className="versionRow" onClick={close} title={t('返回当前稿', 'Current draft')}>
      <RiFileHistoryLine /><span>
        <span className="cut" role="status" title={marks.map(m => markName(m, t)).join(' · ')}>{marks.map(m => markName(m, t)).join(' · ')}</span>
        <small>{t(`第 ${history.length} 版 · 当前稿`, `Version ${history.length} · Current draft`)}</small>
      </span><Chevron direction="right" />
    </Button>}
    {marked.map(entry)}
    {!milestones.length && <p className="versionMeta">{t('写完整篇后可以标为初稿。想记住某次改动，也可以给修改稿取个名字。', 'Finish the story to label the first draft. You can name any revision to keep track of your changes.')}</p>}
    {other.length > 0 && <Disclosure>
      <Summary>{t('其他保存记录', 'Other saves')} <span>{other.length}</span><Chevron /></Summary>
      {other.map(entry)}
    </Disclosure>}</>}
  </div>
}

// Both columns use the same edit script so a retained phrase between changes stays readable.
function changedBody(parts: RevisionPart[], side: 'remove' | 'add') {
  return parts.map(({ kind, text }, i) => kind === 'same' ? text :
    kind === side ? <mark key={i}>{text}</mark> : null)
}

function changesSince(before: Revision, after: Revision, t: ReturnType<typeof useLanguage>['t']) {
  const previous = new Map(before.chapters.map(c => [c.id, c]))
  const current = new Set(after.chapters.map(c => c.id))
  const order = before.chapters.filter(c => current.has(c.id))
  const kept = after.chapters.filter(c => previous.has(c.id))
  const changed = after.chapters.flatMap((c, i) => {
    const old = previous.get(c.id)
    return old && (old.body !== c.body || old.title !== c.title) ? [i + 1] : []
  })
  const added = after.chapters.length - kept.length
  const removed = before.chapters.length - kept.length
  const delta = lengthOf(after.chapters) - lengthOf(before.chapters)
  const differences = [
    changed.length > 4 ? t('修改 ', 'Edited ') + changed.length + t(' 章', ' chapters') :
      changed.length && t(`修改第 ${changed.join('、')} 章`, `Edited Ch. ${changed.join(', ')}`),
    added && t('新增 ', 'Added ') + added + t(' 章', ' chapters'),
    removed && t('删去 ', 'Removed ') + removed + t(' 章', ' chapters'),
    kept.some((c, i) => c.id !== order[i].id) && t('调整章序', 'Reordered chapters'),
    delta && (delta > 0 ? t('增加 ', 'Added ') : t('减少 ', 'Removed ')) + Math.abs(delta).toLocaleString(t('zh-CN', 'en')) + t(' 字', ' chars'),
  ].filter(Boolean)
  return differences.length ? t('当前稿已', 'Current draft · ') + differences.join(t('，', ', ')) : t('章节和正文与当前稿相同', 'No changes to chapters or text')
}

function OldChapter({ project, revision, chapter, blocked, close }: Props & { revision: Revision }) {
  const { t } = useLanguage()
  const [selected, choose] = useState(chapter)
  const [compare, comparing] = useState(false)
  const old = revision.chapters.find(c => c.id === selected)
  const now = project.revision.chapters.find(c => c.id === selected)
  const labels = project.milestones?.filter(m => m.revision_id === revision.id).map(m => markName(m, t))
  const both = compare && old && now
  const parts = useMemo(() => compare && old && now ? revisionParts(old.body, now.body) : [], [compare, old, now])
  return <div className="versionPast">
    <h2>{labels?.length ? labels.join(' · ') : t('历史稿', 'Past draft')}</h2>
    <small className="versionMeta">{metadata(project, revision, t)} {t('· 只读', '· Read-only')}</small>
    <small className="versionMeta">{changesSince(revision, project.revision, t)}</small>
    <VersionTools project={project} revision={revision} blocked={blocked}
      chapter={old && now ? selected : undefined} restored={close} key={selected} />
    <div className="versionChapter">
      <Select value={old ? selected : ''} aria-label={t('历史版本章节', 'Chapters in this version')} onChange={e => choose(e.target.value)}>
        {!old && <option value="" disabled>{t('选择此版章节', 'Select chapter')}</option>}
        {revision.chapters.map((c, i) => <option value={c.id} key={c.id}>{i + 1}　{c.title}</option>)}
      </Select>
      {old && now && <Button aria-pressed={compare} onClick={() => comparing(!compare)}>
        <RiSplitCellsHorizontal />{compare ? t('收起对照', 'Hide comparison') : t('对照本章', 'Compare chapter')}
      </Button>}
    </div>
    {!old ? <p className="versionNote">{t('此版没有你刚才阅读的章节。请选择其他章节。', 'This version lacks the chapter you were reading. Choose another chapter.')}</p> : <>
      {!now && <p className="versionNote">{t('当前稿中没有这一章。', 'The current draft has no such chapter.')}</p>}
      {both && now.body === old.body && <p className="versionNote">{t('这两版的本章正文相同。', 'The text is identical in both versions.')}</p>}
      <div className="versionCompare">
        <section>
          <h3>{both && t('旧稿 · ', 'Earlier draft · ')}{old.title}</h3>
          <p>{!old.body.trim() ? t('本章为空。', 'Empty chapter.') : both ? changedBody(parts, 'remove') : old.body}</p>
        </section>
        {both && <section>
          <h3>{t('当前稿 ·', 'Current draft ·')} {now.title}</h3>
          <p>{now.body.trim() ? changedBody(parts, 'add') : t('本章为空。', 'Empty chapter.')}</p>
        </section>}
      </div>
    </>}
  </div>
}

function OldVersion(props: Props & { id: string; back: () => void }) {
  const { t } = useLanguage()
  const { project, id, back } = props
  const [revision, show] = useState<Revision>()
  const [error, warn] = useState('')
  useEffect(() => {
    let active = true
    readWorkspace(project.id, id).then(data => {
      if (active) show(data.project!.revision)
    }).catch(err => { if (active) warn(explain(err)) })
    return () => { active = false }
  }, [project.id, id])
  return <div className="versionPaper">
    <div className="versionHead">
      <Button onClick={back}><RiArrowLeftLine />{t('全部版本', 'All versions')}</Button>
      {revision && <Export project={project} revision={revision} />}
    </div>
    {error ? <p role="alert" className="versionMeta">{error}</p> :
      revision ? <OldChapter {...props} revision={revision} /> : <p role="status" className="versionNote">{t('正在读取原稿…', 'Loading original…')}</p>}
  </div>
}

export function VersionPanel(props: Props) {
  const { t } = useLanguage()
  const [id, select] = useState<string>()
  return <div className="versionPanel scroll" key={id ?? props.project.id}
    onKeyDown={e => {
      if (id && e.key === 'Escape' && !e.nativeEvent.isComposing) {
        e.stopPropagation()
        select(undefined)
      }
    }}>
    {props.blocked && <p className="versionBlocked" role="status">{t('仅显示已保存内容。请先保存正文或等待任务结束。', 'Only saved text is shown. Save your draft or wait for the task to finish.')}</p>}
    {id ? <OldVersion {...props} id={id} back={() => select(undefined)} /> :
      <VersionList {...props} select={select} />}
  </div>
}
