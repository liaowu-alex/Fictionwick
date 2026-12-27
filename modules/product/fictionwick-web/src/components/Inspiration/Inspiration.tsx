import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RiBookmarkLine, RiCloseLine, RiSparkling2Line, RiAttachment2 } from '@remixicon/react'
import { Button, Dialog, Disclosure, Summary } from '../../boardui'
import { useLanguage } from '../../i18n'
import { notes } from '../../utils/requests'
import { splitInspirations, tagNames, validReferences, type Inspiration } from '../../stores/inspirations'
import { useWorkspace } from '../../stores/workspace'
import { SkillPicker } from '../../pages/Skills/SkillPicker'
import { IdeaEditor, IdeaLibrary } from './IdeaLibrary'
import './inspiration.css'

export { splitInspirations, withInspirations, type Inspiration } from '../../stores/inspirations'

export function useInspirations() {
  return useWorkspace().inspirations
}

export function InspirationDialog({ insert, attached }: { insert: (text: string) => void; attached: () => void }) {
  const { t } = useLanguage()
  const { panel, close, references, attach, warning } = useInspirations()
  const dialog = useRef<HTMLDialogElement>(null)
  const [saved, notify] = useState(false)
  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => notify(false), 2300)
    return () => clearTimeout(timer)
  }, [saved])
  useLayoutEffect(() => {
    if (panel) dialog.current?.showModal()
  }, [panel])
  if (!panel) return saved ? <div className="notice" role="status">{t('已加入灵感收藏', 'Idea saved')}</div> : null
  const cancel = () => dialog.current?.close()
  function apply(items: Inspiration[]) {
    if (attach(items)) { cancel(); attached() }
  }
  return <Dialog ref={dialog} className="inspirationDialog" aria-labelledby="idea-heading" onClose={close}
    onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation() }}>
    <header>
      <h2 id="idea-heading">{panel.kind === 'skills' ? t('引用创作技能', 'Attach writing skills') : panel.kind === 'browse' ? t('灵感收藏', 'Saved ideas') : t('收藏灵感', 'Save idea')}</h2>
      <Button aria-label={t('关闭', 'Close')} onClick={cancel}><RiCloseLine /></Button>
    </header>
    {warning && <p role="alert">{t('引用未保存，请检查浏览器存储。', 'Couldn’t save references. Check browser storage.')}</p>}
    {panel.kind === 'skills' ? <SkillPicker attached={references} attach={apply} />
      : panel.kind === 'browse' ? <IdeaLibrary attached={references}
        insert={text => { cancel(); insert(text) }} attach={apply} /> : <IdeaEditor item={{ id: '', tags: [], text: panel.text, summary: panel.summary }} done={() => { notify(true); cancel() }} cancel={cancel} />}
  </Dialog>
}

export function IdeaDetails({ item }: { item: Inspiration }) {
  const { english, t } = useLanguage()
  return <Disclosure data-skill={item.skill}>
    <Summary title={item.skill ? t('查看技能指令', 'View skill instructions') : item.text}>
      {item.skill ? <RiSparkling2Line /> : <RiAttachment2 />}
      <span className="ideaTags">{item.skill ? t('技能', 'Skill') : tagNames(item.tags, english)}</span>
      <span className="cut">{item.summary}</span>
    </Summary>
    <p>{item.text}</p>
  </Disclosure>
}

export function InspirationAttachments({ picker, disabled }: { picker?: boolean; disabled?: boolean }) {
  const { t } = useLanguage()
  const { references, browse, skills, replace, warning } = useInspirations()
  const hasSkills = references.some(item => item.skill)
  if (!picker && !references.length && !warning) return null
  return <div className="ideaAttachments">
    {picker && <Button className="ideaTrigger" onClick={browse} disabled={disabled}>
      <RiBookmarkLine />{t('引用灵感', 'Use saved ideas')}</Button>}
    {picker && <Button className="ideaTrigger skillTrigger" onClick={skills} disabled={disabled} aria-haspopup="dialog">
      <RiSparkling2Line />{t('引用创作技能', 'Attach writing skills')}</Button>}
    {!!references.length && <div className="ideaAttached scroll" role="group" aria-label={hasSkills ? t('本次技能与参考', 'Skills and references') : t('本次灵感参考', 'References for this message')}>
      {references.map(item => <div key={item.id} className="ideaAttachedItem" data-skill={item.skill}>
        <IdeaDetails item={item} />
        <Button disabled={disabled} className="ideaDetach" aria-label={(item.skill ? t('移除技能', 'Remove skill') : t('移除参考', 'Remove reference')) + ' ' + item.summary}
          onClick={() => replace(references.filter(ref => ref.id !== item.id))}><RiCloseLine /></Button>
      </div>)}
    </div>}
    {!!references.length && <small>{hasSkills ? t('技能仅用于本次任务，以你的要求为先。', 'Skills apply to this request only. Your instructions come first.') : t('以你的要求为先，未指定处参考标签写法。', 'Your instructions come first. Tags guide the remaining choices.')}</small>}
    {warning && <small role="alert">{t('引用未保存，请检查浏览器存储。', 'Couldn’t save references. Check browser storage.')}</small>}
  </div>
}

export function InspirationHistory({ references, trialProject }: { references?: Inspiration[]; trialProject?: string }) {
  const { t } = useLanguage()
  if (trialProject) {
    try {
      const saved: unknown = JSON.parse(notes(trialProject).get('initialIdeas') || '[]')
      if (validReferences(saved)) references = saved
    } catch { return null }
  }
  if (!references?.length) return null
  return <div className="ideaAttached ideaHistory scroll" role="group" aria-label={references.some(item => item.skill) ? t('已发技能与参考', 'Sent skills and references') : t('已发灵感参考', 'Sent references')}>
    {references.map(item => <IdeaDetails key={item.id} item={item} />)}
  </div>
}

export function InspirationMessage({ text, id }: { text: string; id: string }) {
  const { instruction, references } = splitInspirations(text)
  return <>
    {instruction ? <div className="msg" id={id}>{instruction}</div> : <span id={id} />}
    <InspirationHistory references={references} />
  </>
}
