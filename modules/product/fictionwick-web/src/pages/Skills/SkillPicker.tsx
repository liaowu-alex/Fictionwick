import { useRef, useState } from 'react'
import { RiAddLine, RiAttachment2, RiBookmarkFill, RiCheckboxBlankCircleLine, RiCheckboxCircleFill, RiSearchLine } from '@remixicon/react'
import { Button, Input } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useLanguage } from '../../i18n'
import { skillReference, type Inspiration } from '../../stores/inspirations'
import { SkillEditor } from './SkillEditor'
import { catalog, matchesSkill, readFavorites, readSkills } from './skillCatalog'
import { englishCategories } from './skills'
import './skillPicker.css'

export function SkillPicker({ attached, attach }: {
  attached: Inspiration[]; attach: (items: Inspiration[]) => void
}) {
  const { t, english } = useLanguage()
  const [custom, setCustom] = useState(readSkills)
  const [saved] = useState(() => new Set(readFavorites()))
  const [query, search] = useState('')
  const [selected, select] = useState<string[]>([])
  const [expanded, expand] = useState('')
  const [adding, add] = useState(false)
  const addButton = useRef<HTMLButtonElement>(null)
  function leaveEditor() {
    add(false)
    requestAnimationFrame(() => addButton.current?.focus({ preventScroll: true }))
  }
  if (adding) return <div className="skillPicker">
    <SkillEditor inline item={{ id: '', name: '', category: '写作', prompt: '' }} removing={false}
      cancel={leaveEditor} done={rows => {
        setCustom(rows)
        select(ids => [...ids, rows[0].id])
        search('')
        expand('')
        leaveEditor()
      }} />
  </div>

  const all = catalog(custom, english)
  const existing = new Set(attached.map(item => item.id))
  const refs = new Map(all.map(skill => [skill.id, skillReference(skill)]))
  const additions = selected.flatMap(id => {
    const item = refs.get(id)
    return item && !existing.has(item.id) ? [item] : []
  })
  const rank = (id: string) => (id.startsWith('custom.') ? 2 : 0) + Number(saved.has(id))
  const choices = all.filter(skill => matchesSkill(skill, query)).sort((a, b) => rank(b.id) - rank(a.id))
  return <div className="skillPicker">
    <div className="skillSearch">
      <label><RiSearchLine aria-hidden="true" />
        <Input type="search" aria-label={t('搜索技能', 'Search skills')} placeholder={t('搜索技能', 'Search skills')}
          value={query} onChange={event => search(event.target.value)} />
      </label>
      <Button ref={addButton} className="addSkill" disabled={!custom} onClick={() => add(true)}>
        <RiAddLine />{t('添加技能', 'Add skill')}
      </Button>
    </div>
    {!custom && <p role="alert">{t('未能读取个人技能，请检查浏览器存储。', 'Could not read your skills. Check browser storage.')}</p>}
    <ul className="skillResults scroll">
      {!choices.length && <li role="status">{t('没有匹配的技能，换个关键词试试。', 'No matching skills. Try another keyword.')}</li>}
      {choices.map(({ id, name, category, prompt }) => {
        const mine = id.startsWith('custom.')
        const added = existing.has(refs.get(id)!.id)
        const checked = added || selected.includes(id)
        const open = expanded === id
        const action = open ? t('收起指令', 'Hide instructions') : t('查看指令', 'View instructions')
        return <li key={id} className="pickSkill" data-custom={mine}>
          <Button className="chooseSkill" title={name} disabled={added} aria-pressed={checked}
            onClick={() => select(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id])}>
            {checked ? <RiCheckboxCircleFill /> : <RiCheckboxBlankCircleLine />}
            <span>
              <strong>{name}</strong>
              <small>{saved.has(id) && <RiBookmarkFill aria-label={t('已收藏', 'Saved')} />}
                {mine && t('自定义 · ', 'Custom · ')}{t(category, englishCategories[category])}
                {added && t(' · 已附加', ' · Attached')}
              </small>
            </span>
          </Button>
          <Button className="inspectSkill" aria-label={action + ' ' + name} title={action} aria-expanded={open}
            onClick={() => expand(open ? '' : id)}>
            {action}<Chevron direction={open ? 'up' : 'down'} />
          </Button>
          {open && <p className="skillPrompt">{prompt}</p>}
        </li>
      })}
    </ul>
    <div className="skillActions">
      <small role="status">{additions.length
        ? t('已选 ' + additions.length + ' 项', additions.length + ' selected')
        : t('可多选，作为附件发送', 'Choose one or more to attach')}</small>
      <Button className="primary" disabled={!additions.length} onClick={() => attach(additions)}>
        <RiAttachment2 />{t('放入对话', 'Add to chat')}
      </Button>
    </div>
  </div>
}
