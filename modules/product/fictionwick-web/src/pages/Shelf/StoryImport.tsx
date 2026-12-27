import { useState } from 'react'
import { Disclosure, Input, Summary } from '../../boardui'
import { ImportDialog, PreviewList } from '../../components/Library/ImportDialog'
import { storyPreview } from '../../components/Library/libraryText'
import { useLanguage } from '../../i18n'
import { importStory } from '../../services/workspaces'
import { useWorkspace } from '../../stores/workspace'
import { explain, uncertain } from '../../utils/requests'
import { count } from '../../utils/text'

export function StoryImport({ cancel }: { cancel: () => void }) {
  const { t } = useLanguage()
  const { open } = useWorkspace()
  const [preview, setPreview] = useState<ReturnType<typeof storyPreview>>()
  const [single, setSingle] = useState(false)
  const [error, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const [project] = useState(() => crypto.randomUUID())
  const [request, setRequest] = useState(() => crypto.randomUUID())
  const chapters = !preview ? [] : single ? [preview.whole] : preview.chapters
  const emptyBody = !chapters.length || chapters.some(c => !c.body.trim())
  const valid = preview?.title.trim() && chapters.length && !emptyBody && chapters.every(c => c.title.trim())
  async function confirm() {
    if (busy || !valid || !preview) return
    setBusy(true)
    warn('')
    try {
      await importStory(preview.title.trim(), chapters.map(c => ({ ...c, title: c.title.trim() })), project, request)
      open(project)
    } catch (err) {
      // Keep the same project ID when the reply is lost. A retry checks for
      // the exact saved manuscript before attempting another atomic creation.
      if (!uncertain(err)) setRequest(crypto.randomUUID())
      warn(t(explain(err), 'Couldn’t confirm the import. Check your library and try again.'))
      setBusy(false)
    }
  }
  return <ImportDialog title={t('导入作品', 'Import story')} cancel={cancel} busy={busy}
    confirm={confirm} action={t('新建并打开', 'Create and open')} disabled={!valid} error={error}
    load={file => {
      setPreview(storyPreview(file, t('第一章', 'Chapter 1'), t('序章', 'Prologue')))
      setSingle(false)
      warn('')
    }}>
    <small>{t('只导入自己的稿件。确认后新建可编辑作品，同名作品也会保留。不会发送给模型。',
      'Import your own manuscript. This creates a new editable story, even if its title matches another. No model receives your file.')}</small>
    {preview && <>
      <label className="importField">{t('作品名', 'Story title')}
        <Input value={preview.title} disabled={busy} onChange={e => setPreview({ ...preview, title: e.target.value })} />
      </label>
      <div className="importRow">
        <strong>{t('预览 · ' + chapters.length + ' 章', 'Preview · ' + chapters.length + (chapters.length === 1 ? ' chapter' : ' chapters'))}</strong>
        {preview.detected && <label className="importCheck">
          <Input type="checkbox" checked={single} disabled={busy} onChange={e => setSingle(e.target.checked)} />
          {t('全文作为一章', 'Keep entire file as one chapter')}
        </label>}
      </div>
      {emptyBody && <p role="alert">{t('有章节没有正文，请检查文件或将全文作为一章导入。',
        'A chapter has no text. Check the file or import it as a single chapter.')}</p>}
      <PreviewList items={chapters} key={String(single)}>
        {(chapter, index) => <Disclosure>
          <Summary><span className="cut">{chapter.title || t('请填写章名', 'Chapter title required')}</span>
            <small>{count(chapter.body)} {t('字', 'characters')}</small></Summary>
          <label className="importField">{t('章名', 'Chapter title')}
            <Input value={chapter.title} disabled={busy} onChange={event => {
              const renamed = { ...chapter, title: event.target.value }
              setPreview(single ? { ...preview, whole: renamed } :
                { ...preview, chapters: chapters.map((item, i) => i === index ? renamed : item) })
            }} />
          </label>
          <p>{chapter.body}</p>
        </Disclosure>}
      </PreviewList>
    </>}
  </ImportDialog>
}
