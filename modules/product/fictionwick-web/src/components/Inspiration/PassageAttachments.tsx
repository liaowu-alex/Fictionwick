import { formats } from '../../services/attachments'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { RiAttachment2, RiCloseLine, RiLightbulbLine, RiSparkling2Line } from '@remixicon/react'
import { Button, Dialog, Input } from '../../boardui'
import { useLanguage } from '../../i18n'
import { SkillPicker } from '../../pages/Skills/SkillPicker'
import { IdeaDetails, type Inspiration } from './Inspiration'
import { IdeaLibrary } from './IdeaLibrary'
import './passageAttachments.css'

type Picker = { kind: 'ideas' | 'skills'; host: Element }

// The owner supplies this selection’s snapshots. No conversation-wide draft or
// picker state is read or replaced, even when this is opened inside a retry.
export function PassageAttachments({ items, change, label, disabled, triggersOnly, addFiles }: {
  addFiles?: (files: File[]) => void
  items: Inspiration[]; change: (items: Inspiration[]) => void; label: string; disabled?: boolean; triggersOnly?: boolean
}) {
  const { t } = useLanguage()
  const heading = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const [picker, show] = useState<Picker>()
  const ideas = t('引用灵感', 'Use saved ideas')
  const skills = t('引用创作技能', 'Attach writing skills')
  useLayoutEffect(() => {
    if (!picker) return
    if (disabled) dialog.current?.close()
    else dialog.current?.showModal()
  }, [picker, disabled])

  function open(kind: Picker['kind'], trigger: HTMLButtonElement) {
    // Keep the studio theme, but escape clipped columns and any enclosing form.
    show({ kind, host: trigger.closest('.studio') ?? document.body })
  }
  function attach(picked: Inspiration[]) {
    if (disabled) return
    const next = new Map(items.map(item => [item.id, item]))
    for (const item of picked) next.set(item.id, item)
    dialog.current?.close()
    change([...next.values()])
  }
  const buttons = <>
    <Button type="button" className="ideaTrigger" disabled={disabled} aria-label={ideas}
      title={label + ' · ' + ideas} aria-haspopup="dialog" onClick={e => open('ideas', e.currentTarget)}>
      <RiLightbulbLine />
    </Button>
    <Button type="button" className="skillTrigger" disabled={disabled} aria-label={skills}
      title={label + ' · ' + skills} aria-haspopup="dialog" onClick={e => open('skills', e.currentTarget)}>
      <RiSparkling2Line />
    </Button>
    {addFiles && <>
      <Input hidden type="file" multiple ref={files} accept={formats} onChange={event => {
        const selected = Array.from(event.target.files ?? [])
        event.target.value = ''
        if (selected.length) addFiles(selected)
      }} />
      <Button type="button" disabled={disabled} aria-label={label + t(' · 添加文件', ' · Add files')}
        title={label + t(' · 保存附件原件，不发给模型', ' · Save files privately, never sent to a model')}
        onClick={() => files.current?.click()}><RiAttachment2 /></Button>
    </>}
  </>
  return <div className={triggersOnly ? 'passageAttachments passageAttachmentTools' : 'passageAttachments'}
    role="group" aria-label={label}>
    {triggersOnly ? buttons : <div className="passageAttachmentTools"><span>{label}</span>{buttons}</div>}
    {!triggersOnly && !!items.length && <AttachedList items={items} change={change} disabled={disabled} />}
    {picker && createPortal(<Dialog className="inspirationDialog passagePickerDialog" ref={dialog}
      aria-labelledby={heading} onClose={() => show(undefined)}
      onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
      <header>
        <h2 id={heading}>{label} · {picker.kind === 'skills' ? skills : ideas}</h2>
        <Button type="button" aria-label={t('关闭', 'Close')} onClick={() => dialog.current?.close()}><RiCloseLine /></Button>
      </header>
      {picker.kind === 'skills' ? <SkillPicker attached={items} attach={attach} />
        : <IdeaLibrary attached={items} attach={attach} />}
    </Dialog>, picker.host)}
  </div>
}

export function AttachedList({ items, change, disabled, batch }: {
  items: Inspiration[]; change: (items: Inspiration[]) => void; disabled?: boolean; batch?: boolean
}) {
  const { t } = useLanguage()
  return <div className="ideaAttached scroll">
      {items.map(item => <div className="ideaAttachedItem" key={item.id} data-skill={item.skill}>
        {(batch || item.scope === 'batch') && <span className="commonTitle">{t('通用', 'Shared')}</span>}
        <IdeaDetails item={item} />
        <Button type="button" className="ideaDetach" disabled={disabled}
          aria-label={(item.skill ? t('移除技能', 'Remove skill') : t('移除参考', 'Remove reference')) + ' ' + item.summary}
          onClick={() => change(items.filter(ref => ref.id !== item.id))}><RiCloseLine /></Button>
      </div>)}
    </div>
}
