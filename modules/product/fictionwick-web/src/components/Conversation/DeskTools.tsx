import { useLanguage } from '../../i18n'
import { Chevron } from '../../boardui/Chevron'
import { Button, Input } from '../../boardui'
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  RiAttachment2, RiAddLine, RiArrowRightUpLine, RiBookOpenLine,
  RiCheckLine, RiFileTextLine, RiLightbulbLine, RiQuillPenLine,
  RiSparkling2Line, RiSunLine, RiBookmarkLine, RiBookMarkedLine,
} from '@remixicon/react'
import { useInspirations } from '../Inspiration/Inspiration'
import { skillReference } from '../../stores/inspirations'
import { ideas as originalIdeas } from '../../stores/storyIdeas'
import { englishIdeas } from '../../pages/Home/homeCopy'
import { prompts, inChapter, englishSkills } from '../../pages/Skills/skills'
import { useLocation, useNavigate } from 'react-router'
import './deskTools.css'

const starts = [
  { name: '写一段回忆', en: 'Memoir', heading: 'What moment do you remember most clearly?',
    examples: ['Someone said something that day that I’ve never forgotten.', 'If I could go back, the person I’d most like to see is…'], icon: RiSunLine, prompts: [
    '你记得最清楚的，是那天的哪一个瞬间？', '那天，有个人说了一句我一直没忘的话。', '如果能再回到那个地方，我最想见的人是……',
  ] },
  { name: '构思一个故事', en: 'Plot a story', heading: 'What if one everyday detail changed?',
    examples: ['I want to keep it a secret who’s protecting whom until the very end.', 'When they meet again, only one of them recognizes the other.'], icon: RiQuillPenLine, prompts: [
    '如果一件平常的小事突然变了呢？', '我想写一个秘密，直到最后才知道是谁在保护谁。', '我想从一次重逢开始，两个主角中，只有一个人认出了对方。',
  ] },
  { name: '续写已有作品', en: 'Continue', heading: 'Pick up where you left off',
    examples: ['I’ll paste a passage. Help me explore what could happen next.\n'], icon: RiBookOpenLine, prompts: [
    '从上一段接着写', '请根据我接下来贴出的段落，和我讨论后面可以怎么写。\n',
  ] },
]

export function StartPaths({ pick, shelf, example }: { pick: (text: string) => void; shelf?: () => void; example?: ReactNode }) {
  const { english, t } = useLanguage()
  const [active, set] = useState<number>()
  const selected = active === undefined ? undefined : starts[active]
  const options = english && selected?.examples ? selected.examples : selected?.prompts.slice(1) ?? []
  const heading = selected && t(selected.prompts[0], selected.heading)
  return <div className="startPaths" onKeyDown={e => { if (e.key === 'Escape') set(undefined) }}>
    <div className="pathLinks">
      {starts.map(({ name, en, icon: Icon }, i) => <Button key={name} aria-expanded={i === active}
        onClick={() => set(active === i ? undefined : i)} title={t(name, en)}><Icon /><span className="cut">{t(name, en)}</span></Button>)}
    </div>
    {options.length > 0 && <div className="pathOptions" role="group" aria-label={heading}>
      <strong>{heading}</strong>
      {active === 2 && shelf && <Button onClick={shelf}>{t('从我的作品中选择', 'Choose from my works')}<RiArrowRightUpLine /></Button>}
      {options.map(text => <Button key={text} onClick={() => { pick(text); set(undefined) }}>
        {active === 2 ? t('粘贴一段文字', 'Paste a passage') : text}<RiArrowRightUpLine /></Button>)}
      {active === 1 && example}
    </div>}
  </div>
}

export interface Reference { title: string; text: string }
type Menu = 'mode' | 'add' | 'ideas' | 'refs'
interface Props {
  file: RefObject<HTMLInputElement | null>
  attach: () => void
  reading: boolean
  read: (file: File) => Promise<void>
  initial: boolean
  full: boolean
  onMode: (value: boolean) => void
  pick: (s: string) => void
  ideas: readonly string[]
  refs?: Reference[]
  manuscript?: boolean
  blocked: boolean
  children: ReactNode
}

export function DeskTools({ file, attach, reading, read, initial, full, onMode, pick, ideas, refs = [], manuscript, blocked, children }: Props) {
  const { english, t } = useLanguage()
  const modeNames = [t('一起构思', 'Brainstorm'), t('全权委托', 'Delegate')]
  const modeLabel = modeNames[full ? 1 : 0]
  const toolsLabel = initial ? t('给我灵感', 'Ideas') : t('创作工具', 'Tools')
  const ideaText = (text: string) => english ? englishIdeas[originalIdeas.indexOf(text)] ?? text : text
  const here = useLocation()
  const navigate = useNavigate()
  const [menu, show] = useState<Menu>()
  const panel = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const active = useRef<HTMLButtonElement>(null)
  const id = useId()
  const inspirations = useInspirations()
  function close() { show(undefined) }
  const hasIdeas = inspirations.references.some(item => !item.skill)
  const skillPicker = <Button className="skillTrigger" aria-haspopup="dialog" onClick={() => { close(); inspirations.skills() }}>
    <RiSparkling2Line />{t('引用创作技能', 'Attach writing skills')}</Button>
  function choose(text: string) { close(); pick(text) }
  function trigger(name: Menu) {
    return {
      disabled: blocked || reading,
      'aria-expanded': menu === name,
      'aria-controls': menu === name ? id : undefined,
      onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
        active.current = e.currentTarget
        show(menu === name ? undefined : name)
      },
    }
  }
  useEffect(() => {
    if (!menu) return
    function outside(e: Event) {
      if (!host.current?.contains(e.target as Node) ||
        (e.target instanceof Element && e.target.closest('.scopeButton,.send'))) close()
    }
    function key(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
      active.current?.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', key, true)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    panel.current?.scrollIntoView({ block: 'nearest' })
    return () => {
      document.removeEventListener('keydown', key, true)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [menu])
  return <div ref={host} className="deskTools" data-initial={initial}>
    <div className="writerTools trialTools">
      <Button className="addText" aria-label={t('添加素材', 'Add material')} title={t('添加素材', 'Add material')} {...trigger('add')}><RiAddLine /></Button>
      <Button className="modeChoice" title={modeLabel} {...trigger('mode')}>
        <RiQuillPenLine /><span className="cut">{modeLabel}</span><Chevron /></Button>
      <Button className="trialIdeasToggle" title={toolsLabel} {...trigger('ideas')}>
        {initial ? <RiLightbulbLine /> : <RiSparkling2Line />}<span className="cut">{toolsLabel}</span><Chevron />
      </Button>
      {children}
    </div>
    <Input ref={file} type="file" hidden accept=".txt,.md" aria-label={t('选择文本文件', 'Choose a text file')} onChange={e => {
      const chosen = e.target.files?.[0]
      e.target.value = ''
      if (chosen) { close(); void read(chosen) }
    }} />
    {menu && <div id={id} ref={panel} data-tool={menu} className={'toolChoices scroll ' + (menu === 'mode' ? 'trialModes' :
      menu === 'ideas' && initial ? 'trialIdeas' : '')} role="group"
      aria-label={{ ideas: initial ? t('选择一个故事开头', 'Choose a story opening') : t('选择创作工具', 'Choose a writing tool'), mode: t('创作方式', 'Writing mode'), add: t('添加素材', 'Add material'), refs: t('引用本作', 'Quote this work') }[menu]}>
      {menu === 'mode' && modeNames.map((label, index) =>
        <Button key={label} aria-pressed={full === !!index} disabled={!!index && hasIdeas}
          onClick={() => { close(); onMode(!!index) }}>
          {label}{full === !!index && <RiCheckLine />}
          {!!index && hasIdeas && <small>{t('请先移除灵感参考', 'Remove references first')}</small>}
        </Button>)}
      {menu === 'ideas' && (initial ? ideas.map(text =>
        <Button key={text} onClick={() => choose(ideaText(text))}>{ideaText(text)}<RiArrowRightUpLine /></Button>) :
        <>{skillPicker}
          {[...(manuscript ? inChapter : []), ...prompts].map(([label, prompt]) =>
          <Button key={label} onClick={() => {
            close()
            inspirations.attach([skillReference({ id: label, name: t(label, englishSkills[label][0]),
              category: inChapter.some(([name]) => name === label) ? '写作' : '构思', prompt: t(prompt, englishSkills[label][1]) })])
          }} title={t(prompt, englishSkills[label][1])}>{t(label, englishSkills[label][0])}<RiArrowRightUpLine /></Button>)}
          <Button onClick={() => { close(); navigate({ search: here.search, hash: '#skills' }) }}>{t('全部创作技能', 'All writing skills')}<RiArrowRightUpLine /></Button>
          <small>{t('技能会作为附件加入本次对话。', 'Skills attach to this message.')}</small></>)}
      {menu === 'add' && <>
        <Button disabled={reading} onClick={() => { close(); attach() }}><RiAttachment2 />{t('添加图片或文件', 'Attach images or files')}<small>{t('每个 ≤ 5 MB', 'Up to 5 MB each')}</small></Button>
        <Button disabled={reading} onClick={() => file.current?.click()}><RiFileTextLine />{reading ? t('正在读取…', 'Reading…') : t('从本机添加文本', 'Import text')}<small>TXT / MD</small></Button>
        <Button aria-haspopup="dialog" onClick={() => { close(); inspirations.browse() }}><RiBookmarkLine />{t('引用灵感收藏', 'Use a saved idea')}</Button>
        {skillPicker}
        {!!refs.length && <Button onClick={() => show('refs')}><RiBookMarkedLine />{t('引用本作内容', 'Quote this work')}</Button>}
        <small>{t('可拖入文件或粘贴截图，点击发送才会提交。', 'Drop files or paste screenshots. They stay here until you send.')}</small>
      </>}
      {menu === 'refs' && refs.map(({title, text}, i) => <Button key={i} title={title}
        onClick={() => choose('「' + title + '」\n' + text)}><span className="cut">{title}</span><RiArrowRightUpLine /></Button>)}
    </div>}
  </div>
}
