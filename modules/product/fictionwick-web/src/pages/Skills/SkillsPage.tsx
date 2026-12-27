import { archiveSync, saveArchive } from '../../stores/archives'
import { useLanguage } from '../../i18n'
import { Button, Chip, TextField, TextAreaField } from '../../boardui'
import { useEffect, useRef, useState } from 'react'
import { RiAddLine, RiArrowLeftLine, RiArrowRightLine, RiBookmarkFill, RiBookmarkLine, RiSearchLine } from '@remixicon/react'
import { Header } from '../../components/Shell/Shell'
import { notes } from '../../utils/requests'
import { scoped } from '../../stores/access'
import { skillReference, type Inspiration } from '../../stores/inspirations'
import { SkillEditor } from './SkillEditor'
import { catalog, favoriteKey, matchesSkill, readFavorites, readSkills, stages, type CustomSkill } from './skillCatalog'
import { categories, englishCategories } from './skills'
import '../library.css'
import './skills.css'

export default function SkillsPage({ back, use, reason }: {
  back: () => void; use: (item: Inspiration) => void; reason?: string
}) {
  const { t, english } = useLanguage()
  const [custom, setCustom] = useState(readSkills)
  const [editor, update] = useState<{ item: CustomSkill; removing: boolean }>()
  const [saved, setSaved] = useState(readFavorites)
  const [error, warn] = useState('')
  const [query, change] = useState('')
  const [tab, pick] = useState('全部')
  const [selected, select] = useState('')
  const [text, edit] = useState('')
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => { head.current?.focus({ preventScroll: true }) }, [])
  const choices = catalog(custom, english).filter(s => (tab === '全部' || s.category === tab || tab === '收藏' && saved.includes(s.id) ||
    tab === '自定义' && s.id.startsWith('custom.')) && matchesSkill(s, query))
  const [pending, lock] = useState(false)
  async function bookmark(name: string) {
    if (pending) return
    lock(true)
    const list = saved.includes(name) ? saved.filter(n => n !== name) : [...saved, name]
    try {
      if (archiveSync) {
        if (!await saveArchive('favorites', { ids: list })) {
          warn(t('收藏未同步，请重试。', 'Bookmark not synced. Please retry.'))
          return
        }
      } else notes().set(favoriteKey(), JSON.stringify(list))
      setSaved(list)
      warn('')
    } catch { warn(t('浏览器未能保存收藏，请检查存储设置。', 'Couldn’t save this bookmark. Check your browser’s storage settings.')) }
    finally { lock(false) }
  }
  return <section aria-label={t('创作技能', 'Writing skills')} className="skillPage" onKeyDown={e => {
    if (e.key !== 'Escape' || e.nativeEvent.isComposing) return
    e.stopPropagation()
    back()
  }}>
    <Header><Button className="crumb skillBack" onClick={back}><RiArrowLeftLine />{t('返回工作台', 'Back to studio')}</Button></Header>
    <div className="scroll skillScroll"><div className="skillShell">
      <header className="libraryHead"><h1 tabIndex={-1} ref={head}>{t('创作技能', 'Writing skills')}</h1>
        <div className="libraryActions">
          <Button className="primary" disabled={!custom} onClick={() => update({
            item: { id: '', name: '', category: stages.includes(tab) ? tab : '写作', prompt: '' }, removing: false,
          })}><RiAddLine />{t('添加技能', 'Add skill')}</Button>
        </div>
      </header>
      <div className="libraryControls">
        <div className="skillFilters" role="group" aria-label={t('按写作阶段筛选', 'Filter by writing stage')}>
          {categories.map(label => <Button key={label} aria-pressed={tab === label} onClick={() => pick(label)}>{t(label, englishCategories[label])}</Button>)}
        </div>
        <TextField aria-label={t('搜索技能', 'Search skills')} leadingIcon={RiSearchLine} value={query} placeholder={t('搜索技能', 'Search skills')} onChange={change} />
      </div>
      <p>{t('展开技能可调整本次指令。写作时也可以在输入框里选择多个技能，一起发给总监。', 'Open a skill to adjust its instructions for this message. You can also choose several skills in the composer.')}</p>
      {!custom && <p role="alert">{t('未能读取个人技能，请检查浏览器存储。', 'Could not read your skills. Check browser storage.')}</p>}
      {error && <p role="alert">{error}</p>}
      {tab === '收藏' && <small>{archiveSync ? t('保存在本人账号', 'Saved to your account') : scoped ? t('本次登录有效', 'Saved for this session') : t('收藏保存在本机', 'Saved on this device')}</small>}
      {!choices.length && <p role="status">{query ? t('没找到相关技能。试试「人物」或「伏笔」。', 'No results. Try “character” or “clues”.') :
        tab === '自定义' ? t('点击「添加技能」，把常用的写作要求存下来。', 'Choose Add skill to save your own prompts.') :
        t('点技能旁的书签，把常用的留在这里。', 'Bookmark a skill to keep it here.')}</p>}
      {choices.map(skill => {
        const mine = skill.id.startsWith('custom.')
        const { name, prompt } = skill
        const active = selected === skill.id, pinned = saved.includes(skill.id)
        return <article className="skillItem" key={skill.id} data-open={active} data-custom={mine}>
          <Button className="skillChoose" aria-expanded={active} onClick={() => {
            select(active ? '' : skill.id)
            if (!active) edit(prompt)
          }}>
            <span><strong>{name}</strong><Chip variant="caption" color="soft">{mine && t('自定义 · ', 'Custom · ')}{t(skill.category, englishCategories[skill.category])}</Chip></span>
            {!active && <span>{prompt}</span>}
          </Button>
          <Button className="skillSave" aria-label={(pinned ? t('取消收藏', 'Unsave ') : t('收藏', 'Save ')) + name}
            aria-pressed={pinned} disabled={pending} onClick={() => bookmark(skill.id)}>
            {pinned ? <RiBookmarkFill /> : <RiBookmarkLine />}
          </Button>
          {active && <div className="skillEdit">
            <TextAreaField aria-label={t('技能要求', 'Prompt')} rows={3} maxLength={1200} value={text} onChange={edit} />
            <div><small>{reason || t('按当前指令附加，保留草稿文字', 'Attaches these instructions and keeps your draft intact')}</small>
              {mine && <>
                <Button onClick={() => update({ item: skill, removing: false })}>{t('编辑技能', 'Edit skill')}</Button>
                <Button className="warning" onClick={() => update({ item: skill, removing: true })}>{t('删除', 'Delete')}</Button>
              </>}
              <Button className="primary" disabled={!!reason || !text.trim()} onClick={() => use(skillReference({ ...skill, prompt: text.trim() }))}>
                {t('放入对话', 'Add to chat')}<RiArrowRightLine />
              </Button>
            </div>
          </div>}
        </article>
      })}
    </div></div>
    {editor && <SkillEditor {...editor} suggested={editor.item.id ? text : undefined}
      cancel={() => update(undefined)} done={rows => {
      setCustom(rows)
      if (editor.removing && saved.includes(editor.item.id)) {
        if (archiveSync) setSaved(readFavorites())
        else void bookmark(editor.item.id)
      }
      update(undefined)
      select('')
      if (!editor.removing) {
        change('')
        pick('自定义')
      }
    }} />}
  </section>
}
