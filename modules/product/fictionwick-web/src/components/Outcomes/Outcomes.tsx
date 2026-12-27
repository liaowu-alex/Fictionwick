import { archiveSync } from '../../stores/archives'
import { useInspirations } from '../Inspiration/Inspiration'
import { useLanguage } from '../../i18n'
import { Button, Input, Textarea } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useEffect, useRef, useState } from 'react'
import {
  RiAddLine, RiArrowLeftLine, RiArrowRightUpLine, RiChat3Line, RiCloseLine,
  RiEdit2Line, RiFileCopyLine, RiFilePaper2Line, RiFolderOpenLine, RiStickyNoteLine,
} from '@remixicon/react'
import { directory, localScope, writing, type Outcome, type Outcomes } from './catalog'
import { scoped } from '../../stores/access'
import { count } from '../../utils/text'
import { ReadingSize } from './ReadingSize'
import './outcomes.css'

export { useOutcomes } from './catalog'
export { ReadingSize, useReadingSize } from './ReadingSize'

type Props = {
  files: Outcomes
  onBack: () => void
  onVersions?: () => void
  backLabel: string
  onPlan?: (id: string) => void
  onDiscuss?: (text: string) => void
}

type Translate = ReturnType<typeof useLanguage>['t']

// Only translate the catalog's generated metadata. Author notes and story text
// stay in the language in which they were written.
const labels: Record<string, string> = {
  '故事构思': 'Outline', '章节安排': 'Chapters', '文风试写': 'Style samples',
  '核心冲突': 'Central conflict', '人物': 'Characters', '关键选择': 'Key decisions',
  '情绪变化': 'Emotional arc', '伏笔': 'Setup', '结局': 'Ending', '收费建议': 'Paywall',
  '全篇免费': 'Free', '跟随免费末章划分': 'After the last free chapter',
  '待复核': 'Needs review', '已确认': 'Approved', '待确认': 'Pending',
  '构思副本': 'Outline copy', '笔记': 'Note', '开篇': 'Opening', '自定文风': 'Custom style',
}

function label(text: string, t: Translate) {
  return t(text, labels[text] ?? text
    .replace(/^第 (\d+) 章　/u, 'Chapter $1 · ')
    .replace(/^第 (\d+) 章开始收费$/u, 'Paid from Chapter $1')
    .replace(/ · 已选$/u, ' · Selected').replace(/ · 总监推荐$/u, ' · Recommended'))
}

function titleOf(item: Outcome, t: Translate) {
  if (item.id === 'opening') return t(item.title, 'Opening · Director’s advice')
  return item.original ? t(item.title, item.title.replace(/^完整构思 · 第 (\d+) 份$/u, 'Story outline $1')) : item.title
}

function storageNote(t: Translate) {
  return t(localScope, archiveSync ? 'Saved notes are available with this story on your other devices.' : scoped
    ? 'Notes are encrypted on this device. Use the same account and verification code in this browser to reopen them.'
    : 'Notes are stored on this device and shared across demo accounts.')
}

function excerpt(item: Outcome, t: Translate) {
  if (item.pages) return item.pages[0].sections[0]?.lines[0] || t('查看故事构思', 'View story outline')
  const body = item.text.trim()
  const line = body.startsWith(item.title) ? body.slice(item.title.length).replace(/^[。？！\s]+/u, '') : body
  return line || count(body) + t(' 字', ' chars')
}

function Directory({ files }: { files: Outcomes }) {
  const { t } = useLanguage()
  const [search, find] = useState('')
  const keyword = search.trim().toLowerCase()
  const matching = files.items.filter(item => [item.title, titleOf(item, t), item.text].some(s => s.toLowerCase().includes(keyword)))
  function add() {
    if (!files.edits[writing]) files.edit(writing, { id: 'note:custom-' + crypto.randomUUID(), title: '', text: '' })
    files.open(writing)
  }
  return <div className="outcomeLibrary">
    <div className="outcomeTools">
      <h2>{t('本作文件', 'Project files')}</h2>
      {files.book && <Button className="accent" disabled={files.blocked || files.saving} onClick={add}>
        <RiAddLine />{files.edits[writing] ? t('继续编辑笔记', 'Resume note') : t('新建笔记', 'New note')}
      </Button>}
    </div>
    {files.count > 4 && <Input type="search" aria-label={t('查找创作成果', 'Search files')} placeholder={t('搜索标题或内容', 'Search titles or text')}
      value={search} onChange={e => find(e.target.value)} />}
    {!files.count && files.blocked ? null : !files.count ? <div className="outcomeBlank">
      <RiFolderOpenLine />
      <h3>{t('还没有创作成果', 'No files yet')}</h3>
      <p>{files.book ? t('整理好的故事构思会出现在这里。也可以从总监的回复中保存笔记。', 'Outlines and saved notes from the director will appear here.') : t('开始讨论后，可在这里找回构思和笔记。', 'Start a conversation to collect outlines and notes.')}</p>
    </div> : !matching.length ? <p className="outcomeInfo">{t('没有找到匹配的成果。', 'No matching files. ')}<Button onClick={() => find('')}>{t('清除搜索', 'Clear search')}</Button></p>
      : matching.map(item => <Button key={item.id} className="outcomeFile" onClick={() => files.open(item.id)}>
        {item.original ? <RiFilePaper2Line /> : <RiStickyNoteLine />}
        <span>
          <b className="cut" title={titleOf(item, t)}>{titleOf(item, t)}</b>
          <small className="cut">{excerpt(item, t)}</small>
        </span>
        <small>{files.edits[item.id] ? t('编辑中', 'Editing') : label(item.status, t)}</small>
        <Chevron direction="right" />
      </Button>)}
    {files.book && <p className="outcomeInfo">{storageNote(t)}</p>}
  </div>
}

function PlanPages({ item }: { item: Outcome }) {
  const { t } = useLanguage()
  const [index, setIndex] = useState(0)
  const pages = item.pages!
  return <>
    <div className="outcomeContents" role="group" aria-label={t('构思内容', 'Outline sections')}>
      {pages.map((part, i) => <Button key={part.label} aria-pressed={index === i} onClick={() => setIndex(i)}>
        {label(part.label, t)}
      </Button>)}
    </div>
    <div className="outcomeSections" key={index}>
      {(pages[index] ?? pages[0]).sections.map((section, i) => <section key={i}>
        <h3>{label(section.label, t)}</h3>
        {section.lines.map((line, j) => line && <p key={j}>{section.label === '收费建议' && j === 0 ? label(line, t) : line}</p>)}
      </section>)}
    </div>
  </>
}

function Page({ item, files, onDiscuss, onPlan }: Pick<Props, 'files' | 'onDiscuss' | 'onPlan'> & { item: Outcome }) {
  const { t } = useLanguage()
  const inspirations = useInspirations()
  const original = item.original
  function edit() {
    files.edit(item.id, {
      id: original ? 'note:copy-' + crypto.randomUUID() : item.id,
      title: original ? titleOf(item, t) + t(' · 副本', ' · Copy') : item.title, text: item.text, source: original || item.source,
    })
  }
  return <>
    <div className="outcomeTools">
      <Button onClick={() => files.open()}><RiArrowLeftLine />{t('全部成果', 'All files')}</Button>
      {item.id !== 'opening' && !item.stale && <Button disabled={files.blocked || files.saving} onClick={edit}>
        {original ? <><RiFileCopyLine />{t('编辑副本', 'Edit a copy')}</> : <><RiEdit2Line />{t('编辑笔记', 'Edit note')}</>}
      </Button>}
    </div>
    <article>
      <h2>{titleOf(item, t)}</h2>
      <div className="outcomeInfo">
        {item.id === 'opening' ? t('这是总监读到第一句时给出的建议。', 'The director’s response to your opening line.') :
          item.stale ? t('原构思的依据已停用，请重新整理后再使用。', 'The original sources are no longer available. Refresh the outline before using it.') :
          original ? label(item.status, t) + t(' · 原构思保留，编辑将另存副本。', ' · Edits are saved as a copy. The original is preserved.') :
            (item.source ? t('构思副本 · 未替换原构思。', 'Outline copy. Original unchanged. ') : '') + storageNote(t)}
      </div>
      {!item.stale && (onDiscuss || original && onPlan) && <div className="outcomeActions">
        {!original && <Button onClick={() => inspirations.collect(item.text, titleOf(item, t))}>
          <RiStickyNoteLine />{t('收藏为灵感', 'Save as idea')}</Button>}
        {original && onPlan && <Button onClick={() => onPlan(original)}><RiArrowRightUpLine />{t('核对构思与文风', 'Review outline and style')}</Button>}
        {onDiscuss && <Button title={t('填入对话框，确认后再发送', 'Add to chat for review before sending')} onClick={() => onDiscuss(
          t('请和我讨论这份' + (item.source ? '修改后的构思' : '创作成果') + '《' + item.title + '》。',
            'Please discuss ' + (item.source ? 'the revised outline' : 'the file') + ' “' + titleOf(item, t) + '” with me.') + '\n' + item.text
        )}><RiChat3Line />{t('与总监讨论', 'Discuss')}</Button>}
      </div>}
      {item.pages ? <PlanPages item={item} /> : <p className="outcomeText">{item.text}</p>}
    </article>
  </>
}

function Editor({ files }: { files: Outcomes }) {
  const { t } = useLanguage()
  const id = files.selected!
  const draft = files.edits[id]
  const copy = !!files.current?.original
  const stale = files.current?.stale
  const locked = files.saving || files.blocked
  return <form className="outcomeEdit" aria-busy={files.saving} onSubmit={async event => {
    event.preventDefault()
    if (locked || stale || !draft.text.trim() || !draft.title.trim()) return
    if (await files.store({ ...draft, title: draft.title.trim() })) files.edit(id)
  }}>
    <div className="outcomeTools">
      <Button type="button" disabled={files.saving} onClick={() => {
        files.edit(id)
        if (id === writing) files.open()
      }}>{t('取消', 'Cancel')}</Button>
      <Button type="submit" className="primary" disabled={locked || stale || !draft.text.trim() || !draft.title.trim()}>
        {copy ? t('保存副本', 'Save copy') : t('保存笔记', 'Save note')}
      </Button>
    </div>
    <p className="outcomeInfo">{stale ? t('原构思的依据已停用。请先复制改动并重新核对。', 'An original source is unavailable. Copy your changes and review the outline again.') :
      (copy ? t('另存为笔记，原构思与正文不变。', 'This creates a note. Your outline and manuscript stay unchanged. ') : '') + t('离开本作前请保存。', 'Save before leaving this project. ') + storageNote(t)}</p>
    <Input aria-label={t('笔记标题', 'Note title')} placeholder={t('给笔记取个名字', 'Name this note')} readOnly={files.saving} value={draft.title} maxLength={80}
      onChange={e => files.edit(id, { ...draft, title: e.target.value })} />
    <Textarea aria-label={t('笔记内容', 'Note text')} placeholder={t('写下想留住的细节…', 'Save a detail you want to remember…')} readOnly={files.saving} value={draft.text}
      onChange={e => files.edit(id, { ...draft, text: e.target.value })} />
  </form>
}

export function OutcomePanel({ files, onBack, onVersions, backLabel, onPlan, onDiscuss }: Props) {
  const { t } = useLanguage()
  const scroll = useRef<HTMLDivElement>(null)
  const editing = !!files.selected && !!files.edits[files.selected]
  useEffect(() => {
    const view = scroll.current
    if (!view) return
    view.scrollTop = 0
    if (editing) {
      const editor = view.querySelector<HTMLTextAreaElement | HTMLInputElement>('input,textarea')
      editor?.focus({ preventScroll: true })
    } else view.focus({ preventScroll: true })
  }, [files.selected, editing])
  if (!files.selected) return null
  return <section className="outcomePanel" aria-label={t('创作成果', 'Files')} data-reading-size={files.size}
    onKeyDown={e => {
      if (e.key !== 'Escape' || e.nativeEvent.isComposing || e.defaultPrevented) return
      e.stopPropagation()
      if (files.selected !== directory) files.open()
      else onBack()
    }}>
    <header className="outcomeBar">
      <Button onClick={onBack}>{backLabel}</Button>
      <Button className="activeFileTab" aria-current="page" onClick={() => files.open()}>
        {t('创作成果', 'Files')}{files.count > 0 && <small>{files.count}</small>}
      </Button>
      {onVersions && <Button className="versionEntry" onClick={onVersions}>{t('版本', 'Versions')}</Button>}
      <ReadingSize size={files.size} setSize={files.setSize} />
      <Button aria-label={t('收起创作成果', 'Close files')} title={t('收起创作成果', 'Close files')} onClick={onBack}><RiCloseLine /></Button>
    </header>
    <div className="outcomeScroll scroll" tabIndex={-1} ref={scroll}>
      <div className="outcomePage" key={files.selected}>
        {files.error && <p role="alert">{files.error}</p>}
        {(files.loading || files.saving) && <p className="outcomeInfo" role="status">
          {files.loading ? t('正在读取本机笔记…', 'Loading local notes…') : t('正在保存笔记…', 'Saving note…')}
        </p>}
        {editing ? <Editor files={files} /> :
          files.current ? <Page files={files} item={files.current} onPlan={onPlan} onDiscuss={onDiscuss} /> :
            <Directory files={files} />}
      </div>
    </div>
  </section>
}
