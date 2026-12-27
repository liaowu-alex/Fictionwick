import { archiveSync, saveArchive } from '../../stores/archives'
import { useState } from 'react'
import { Button, Input, Select, Textarea } from '../../boardui'
import { ImportDialog } from '../../components/Library/ImportDialog'
import { skillPreview } from '../../components/Library/libraryText'
import { useLanguage } from '../../i18n'
import { scoped } from '../../stores/access'
import { notes } from '../../utils/requests'
import { englishCategories } from './skills'
import { readSkills, stages, storageKey, type CustomSkill } from './skillCatalog'

export function SkillEditor({ item, removing, suggested, done, cancel, inline }: {
  item: CustomSkill; removing: boolean; suggested?: string; done: (rows: CustomSkill[]) => void; cancel: () => void; inline?: boolean
}) {
  const { t } = useLanguage()
  const [name, setName] = useState(item.name)
  const [category, change] = useState(item.category)
  const [prompt, edit] = useState(suggested ?? item.prompt)
  const [error, warn] = useState('')
  const title = removing ? t('删除技能', 'Delete skill') : item.id ? t('编辑技能', 'Edit skill') : t('添加技能', 'Add skill')
  const [id] = useState(() => item.id || 'custom.' + crypto.randomUUID())
  const [busy, lock] = useState(false)
  async function save() {
    if (busy) return
    lock(true)
    try {
      const latest = readSkills()
      if (!latest) throw new Error()
      if (item.id && JSON.stringify(latest.find(row => row.id === item.id)) !== JSON.stringify(item)) {
        warn(t('技能已变更，请重新打开后核对。', 'This skill changed elsewhere. Reopen it and check your edits.'))
        return
      }
      const remaining = latest.filter(row => row.id !== item.id)
      if (!removing && remaining.some(row => row.name.toLowerCase() === name.trim().toLowerCase())) {
        warn(t('已有同名个人技能，请换个名称。', 'You already have a skill with this name. Choose a different name.'))
        return
      }
      const next = removing ? remaining : [{
        id, name: name.trim(), category, prompt: prompt.trim(),
      }, ...remaining]
      if (archiveSync) {
        const value = removing ? null : { name: name.trim(), category, prompt: prompt.trim() }
        if (!await saveArchive('skill', value, id)) {
          warn(t('技能未同步。请核对连接和存档版本。', 'Skill not synced. Check your connection and version.'))
          return
        }
      } else notes().set(storageKey(), JSON.stringify(next))
      done(next)
    } catch { warn(t('保存失败，请检查浏览器存储。', 'Could not save. Check browser storage.')) }
    finally { lock(false) }
  }
  const action = removing ? t('确认删除', 'Confirm deletion') : t('保存技能', 'Save skill')
  const disabled = busy || !removing && (!name.trim() || !prompt.trim() || prompt.length > 1200)
  const fields = removing ? <p>{t('删除「' + name + '」？已附加的技能仍保留当时的指令。', 'Delete “' + name + '”? Existing attachments will keep their instructions.')}</p> : <>
      <label className="importField">{t('技能名称', 'Skill name')}
        <Input autoFocus={inline} value={name} onChange={e => setName(e.target.value)} placeholder={t('如「留白式结尾」', 'e.g. An open ending')} />
      </label>
      <label className="importField">{t('写作阶段', 'Writing stage')}
        <Select value={category} onChange={e => change(e.target.value)}>
          {stages.map(stage => <option key={stage} value={stage}>{t(stage, englishCategories[stage])}</option>)}
        </Select>
      </label>
      <label className="importField">{t('技能指令', 'Instructions')}
        <Textarea rows={5} value={prompt} onChange={e => edit(e.target.value)}
          placeholder={t('写下或粘贴给总监的要求…', 'Write or paste instructions for the director…')} />
        <small role={prompt.length > 1200 ? 'alert' : undefined}>
          {prompt.length} / 1200 {prompt.length > 1200 && t('请缩短后再保存。', 'Shorten the instructions to save.')}
        </small>
      </label>
      <small>{archiveSync ? t('保存在本人账号。', 'Saved to your account. ') : scoped ? t('仅本次登录可用。', 'Available for this session. ') : t('保存在本机浏览器。', 'Saved in this browser. ')}
        {item.id ? t('修改后，已附加的技能仍保留当时的指令。', 'Existing attachments keep their original instructions.') :
          t('技能会作为附件放入对话，由你决定何时发送。', 'Attach the skill to a draft and send it when you’re ready.')}</small>
    </>
  if (inline) return <div className="skillQuickAdd" onKeyDown={event => {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
    event.preventDefault()
    event.stopPropagation()
    cancel()
  }}>
    <strong>{title}</strong>
    {fields}
    {error && <p role="alert">{error}</p>}
    <div className="skillActions">
      <Button onClick={cancel}>{t('取消', 'Cancel')}</Button>
      <Button className="primary" onClick={save} disabled={disabled}>{action}</Button>
    </div>
  </div>
  return <ImportDialog title={title} cancel={cancel} confirm={save} busy={busy} error={error} action={action} disabled={disabled}
    load={removing || item.id ? undefined : file => {
      const skill = skillPreview(file)
      setName(skill.name)
      edit(skill.prompt)
      warn('')
    }}>
    {fields}
  </ImportDialog>
}
