import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import { useState } from 'react'
import type { Draft } from '../../hooks/useDraft'
import type { LocalDraft } from '../../stores/drafts'
import { useWorkspace } from '../../stores/workspace'
import { download } from '../../utils/files'

function CopyActions({ copy, draft }: { copy: LocalDraft; draft: Draft }) {
  const { t } = useLanguage()
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState(false)
  const { busy } = useWorkspace()
  return <div className="row">
    <Button className="accent" onClick={async () => {
      try {
        await download(copy.chapter.title + t('-未保存副本', '-unsaved-copy'), new Blob([copy.chapter.title + '\n\n' + copy.chapter.body],
          { type: 'text/plain;charset=utf-8' }))
        setError(false)
      } catch { setError(true) }
    }}>{t('另存副本', 'Save a copy')}</Button>
    {error && <span role="alert">{t('下载失败，请复制文字或重试。', 'Download failed. Copy the text or try again.')}</span>}
    {confirm ? <>
      <Button disabled={busy} onClick={() => draft.discard(copy)}>{t('确认丢弃此副本', 'Discard this copy')}</Button>
      <Button onClick={() => setConfirm(false)}>{t('取消', 'Cancel')}</Button>
    </> : <Button disabled={busy} onClick={() => setConfirm(true)}>{t('放弃修改', 'Discard changes')}</Button>}
  </div>
}

function Comparison({ copy, draft, resume }: { copy: LocalDraft; draft: Draft; resume?: () => void }) {
  const { t } = useLanguage()
  const { data: { project }, busy } = useWorkspace()
  const saved = project?.revision.chapters.find(c => c.id === copy.chapter.id)
  const [expanded, show] = useState(draft.conflict)
  return <section className="comparison">
    <div className="spread">
      <strong>{project && copy.base_id !== project.revision.id ? t('底稿已变化', 'The saved draft has changed') : t('有未保存的副本', 'Unsaved copy')}　{copy.chapter.title}</strong>
      <Button aria-expanded={expanded} onClick={() => show(!expanded)}>{expanded ? t('收起对照', 'Hide comparison') : t('查看差异', 'Compare')}</Button>
    </div>
    <div className={'reveal' + (expanded ? ' open' : '')} inert={!expanded}><div>
      <div className="compareText">
        {project && <div><small>{t('当前正文', 'Current text')}　{saved?.title}</small><p>{saved ? saved.body || t('空章', 'Empty chapter') : t('目录中已无此章', 'Chapter no longer in contents')}</p></div>}
        <div><small>{t('未保存副本', 'Unsaved copy')}　{copy.chapter.title}</small><p>{copy.chapter.body || t('空章', 'Empty chapter')}</p></div>
      </div>
      <div className="spread">
        {(!project || saved) && <Button className="secondary" disabled={busy || (draft.dirty && copy.id !== draft.edit?.id)}
          onClick={() => { draft.compare(copy); resume?.() }}>{t('取回到编辑器', 'Restore in editor')}</Button>}
        <CopyActions copy={copy} draft={draft} />
      </div>
    </div></div>
  </section>
}

export function DraftCopies({ draft, resume }: { draft: Draft; resume?: () => void }) {
  const { t } = useLanguage()
  const { copies, conflict, edit, failed, unavailable } = draft
  if (!edit && !copies.length) return null
  return <div className="draftCopies scroll">
    {(failed || unavailable) && <p role="alert">
      {failed && t('保存失败，未保存文字可另存。', 'Save failed. You can still download a copy.')}
      {unavailable && t('本机存储不可用，修改仅在内存中，关闭页面会丢失。', 'Storage is unavailable. Closing this page will lose your edits.')}
    </p>}
    {edit && (conflict ? <Comparison copy={edit} draft={draft} resume={resume} />
      : <div className="spread">
        <span className="warning">{t('未保存', 'Unsaved')}</span>
        <CopyActions copy={edit} draft={draft} />
      </div>)}
    {copies.map(copy => <Comparison key={copy.id} copy={copy} draft={draft} resume={resume} />)}
  </div>
}
