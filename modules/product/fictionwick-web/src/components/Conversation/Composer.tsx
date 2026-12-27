import { GhostTextarea } from './GhostTextarea'
import { usePreferences } from '../../pages/Profile/preferences'
import { useLanguage } from '../../i18n'
import { formats, prepare } from '../../services/attachments'
import { InspirationAttachments } from '../Inspiration/Inspiration'
import { Attachments } from './Attachments'
import { Button, Input } from '../../boardui'
import { scoped } from '../../stores/access'
import { useLayoutEffect, useRef, useState, type RefObject, type ReactNode } from 'react'
import { RiArrowUpLine, RiInformationLine, RiStopFill } from '@remixicon/react'
import { FullGrant } from '../Grant/FullGrant'
import { GrantPreview } from '../Grant/GrantPreview'
import { useWorkspace } from '../../stores/workspace'
import { notes } from '../../utils/requests'
import { ideas } from '../../stores/storyIdeas'
import { englishIdeas } from '../../pages/Home/homeCopy'
import { DeliveryBar } from './DeliveryBar'
import { DeskTools, StartPaths, type Reference } from './DeskTools'
import './chatPolish.css'

// Keep errors as stable values so an open warning follows the language switch.
const fileHints: Record<string, string> = {
  '文件未添加。请稍后重新选择。': 'File not added. Select it again shortly.',
  '文件未添加。请选择 128 KB 以内的 TXT 或 Markdown 文本。': 'Select a TXT or Markdown file up to 128 KB.',
  '没有读到可用的文字。': 'No readable text found.',
  '无法读取，请使用 UTF-8 编码的文本。': 'Could not read the file. Use UTF-8 text.',
  '请等本次提交或读取结束后再添加。': 'Wait until sending or loading finishes before adding more files.',
  '附件仅用于对话。请切换到「一起构思」后添加。': 'Attachments are for chat only. Switch to Brainstorm to add them.',
  '读取失败，请重新选择。': 'Could not read the file. Select it again.',
  '请切换到「一起构思」发送附件。': 'Switch to Brainstorm to send attachments.',
  '请先发送或移除附件，再切换全权委托。': 'Send or remove the attachments before switching to Delegate.',
  '每条消息最多附 4 个文件。请移除一些后重试。': 'Attach up to four files per message. Remove some and try again.',
  '支持 PNG、JPG、GIF、WebP、PDF 和 UTF-8 的 TXT、MD。': 'Choose PNG, JPG, GIF, WebP, PDF or UTF-8 TXT and MD files.',
  '请选择非空文件，每个文件不超过 5 MB。': 'Choose nonempty files up to 5 MB each.',
  '请检查文件名，去掉路径或特殊符号，最多 160 个字符。': 'Use a file name up to 160 characters without paths or special characters.',
  '图片未发送。无法预览，请重新选择有效的图片。': 'Image not sent. Preview failed. Choose a valid image.',
  '无法读取 PDF，请重新选择。': 'Could not read the PDF. Select it again.',
}

export function Composer({ input, initial, manuscript, fill, onSend, blocked, started, refs, pick, example, stop, hasHistory }: {
  hasHistory: boolean
  input: RefObject<HTMLTextAreaElement | null>
  initial: boolean; manuscript?: boolean; fill?: boolean; onSend: () => void; blocked: boolean; started: () => void
  refs: Reference[]; pick: (line: string) => void; example?: ReactNode; stop?: () => void
}) {
  const { english, t } = useLanguage()
  const { draft, files, inspirations, delivery, edit, busy, openingText, open, data: { project }, guest, commission } = useWorkspace()
  const [over, hover] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const hasFiles = !!files.items.length
  const hasIdeas = inspirations.references.some(item => !item.skill)
  const empty = !draft.trim() && !hasFiles && !inspirations.manual.length
  const [fileError, warnFile] = useState('')
  const [reading, setReading] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const latestPick = useRef(pick)
  useLayoutEffect(() => { latestPick.current = pick }, [pick])
  async function readFile(selected: File) {
    if (busy || reading) return warnFile('文件未添加。请稍后重新选择。')
    if (selected.size > 128 * 1024 || !/\.(txt|md)$/i.test(selected.name)) {
      return warnFile('文件未添加。请选择 128 KB 以内的 TXT 或 Markdown 文本。')
    }
    setReading(true)
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await selected.arrayBuffer()).trim()
      if (!file.current) return
      if (!text || text.includes('\0')) warnFile('没有读到可用的文字。')
      else { warnFile(''); latestPick.current(text) }
    } catch { warnFile('无法读取，请使用 UTF-8 编码的文本。') }
    finally { setReading(false) }
  }
  async function addFiles(chosen: File[]) {
    if (!chosen.length) return
    if (busy || reading) return warnFile('请等本次提交或读取结束后再添加。')
    if (full) return warnFile('附件仅用于对话。请切换到「一起构思」后添加。')
    setReading(true)
    try {
      const next = await prepare(chosen, files.items.length)
      if (!picker.current) return
      files.setFiles([...files.items, ...next])
      warnFile('')
      guide(false)
      input.current?.focus()
    } catch (error) {
      warnFile(error instanceof Error ? error.message : '读取失败，请重新选择。')
    } finally { setReading(false) }
  }
  function importFile(event: React.SyntheticEvent, data: DataTransfer) {
    if (!data.files.length) return
    event.preventDefault()
    void addFiles(Array.from(data.files))
  }
  const merged = !guest && !project && !!draft && !!notes().get('merged')
  const [preview, setPreview] = useState(false)
  const { prefs } = usePreferences()
  const requested = (!project || !scoped) && new URLSearchParams(location.search).get('intent') === 'full'
  const [localFull, setFull] = useState<boolean | undefined>(requested ? true : undefined)
  const full = guest?.trial.full ?? localFull ??
    (!project && !openingText && !hasFiles && !hasIdeas && prefs.writingMode === 'full')
  const needsBrief = full && !draft.trim() && !guest?.trial.seed
  const [grant, setGrant] = useState(!guest && requested)
  const [composing, compose] = useState(false)
  const [hint, guide] = useState(false)
  const ended = useRef(-Infinity)
  useLayoutEffect(() => {
    const area = input.current!
    // Native sizing follows line wrapping, font changes and restored drafts.
    if (CSS.supports('field-sizing', 'content')) {
      if (merged) area.scrollTop = area.scrollHeight
      return
    }
    const fit = () => {
      area.style.height = 'auto'
      area.style.height = area.scrollHeight + 'px'
    }
    fit()
    if (merged) area.scrollTop = area.scrollHeight
    let width = area.clientWidth
    const observer = new ResizeObserver(() => {
      if (area.clientWidth === width) return
      width = area.clientWidth
      fit()
    })
    observer.observe(area)
    return () => observer.disconnect()
  }, [draft, input, merged])
  function submit() {
    if (busy || stop || composing || reading) return
    if (needsBrief || full && hasIdeas) return
    if (full && hasFiles) return warnFile('请切换到「一起构思」发送附件。')
    if (empty) { guide(true); return }
    setPreview(false)
    warnFile('')
    if (guest) return guest.send()
    if (full) setGrant(true)
    else onSend()
  }
  const scopeLabel = preview ? t('收起说明', 'Hide details') : t('发送范围与费用', 'Scope and cost')
  const label = stop ? t('停止生成', 'Stop generating') : busy ? t('正在提交', 'Submitting') : full && !guest ? t('核对委托范围与费用', 'Review scope and cost') : t('发送', 'Send')
  return <div className="composer" data-guide={hint && empty} data-over={over}
    onKeyDown={event => {
      if (event.key === 'Escape' && commission && grant && !busy && !event.nativeEvent.isComposing) {
        setGrant(false)
        input.current?.focus()
      }
    }}
    onPaste={event => importFile(event, event.clipboardData)}
    onDragOver={event => {
      if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); hover(true) }
    }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hover(false) }}
    onDrop={event => { hover(false); importFile(event, event.dataTransfer) }}>
    <Input type="file" multiple hidden accept={formats} ref={picker} aria-label={t('选择图片或文件', 'Choose images or files')}
      onChange={event => {
        const chosen = Array.from(event.target.files ?? [])
        event.target.value = ''
        void addFiles(chosen)
      }} />
    {delivery && <DeliveryBar key={delivery.at} input={input} stopped={!!stop} />}
    {fileError && <div className="deliveryBar fileWarning">
      <p role="alert">{english ? fileHints[fileError] ?? fileError : fileError}</p>
      <div className="deliveryActions">
        <Button disabled={reading || busy} onClick={() => picker.current?.click()}>{t('重新选择', 'Choose again')}</Button>
        <Button onClick={() => { warnFile(''); input.current?.focus() }}>{t('移除', 'Remove')}</Button>
      </div>
    </div>}
    {merged && <p role="status" className="mergeHint">{t('保留了上次未发送的草稿，新开头已接在下方。请核对后再发送。', 'We added the new opening below your unsent draft. Review it before sending.')}</p>}
    <div className="box">
      <InspirationAttachments disabled={busy || reading} />
      <Attachments items={files.items} project={project?.id} busy={busy || reading} remove={id => {
        files.setFiles(files.items.filter(item => item.id !== id))
        warnFile('')
        input.current?.focus()
      }} />
      {hasFiles && <p className="attachmentNote" role="status">{busy ? t('正在提交…', 'Submitting…') : guest
        ? t('附件暂留本页，保存作品时上传。暂不识别内容。', 'Attachments stay in this tab until you save. Their contents are not analyzed.') : t('附件随消息保存，暂不识别内容。', 'Attachments are saved with the message. Their contents are not analyzed.')}</p>}
      <GhostTextarea className="chatDraft" scope={project?.id} context={project?.title} suspended={busy || !!stop || reading} ref={input} rows={1} aria-label={t('和总监讨论', 'Chat with the director')} readOnly={!!openingText || busy && (!project || !!guest)}
        maxLength={guest ? 1200 : undefined}
        placeholder={initial ? t('一个人、一段经历，或一个念头…', 'A person, a memory, an idea…') : manuscript ? t('和总监聊聊这一章…', 'Discuss this chapter with the director…') : t('继续和总监聊聊…', 'Continue the conversation…')}
        value={draft} onChange={event => { guide(false); edit(event.target.value) }}
        onCompositionStart={() => compose(true)}
        onCompositionEnd={() => { compose(false); ended.current = performance.now() }}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.shiftKey) return
          event.preventDefault()
          if (performance.now() - ended.current < 500) {
            ended.current = -Infinity
            return
          }
          submit()
        }} />
      <DeskTools file={file} attach={() => picker.current?.click()} reading={reading} read={readFile} initial={initial} full={full} blocked={busy} manuscript={manuscript}
        refs={refs} ideas={(english ? englishIdeas : ideas).slice(0, 3)} pick={pick}
        onMode={value => {
          if (value && hasFiles) return warnFile('请先发送或移除附件，再切换全权委托。')
          warnFile('')
          if (guest) guest.setFull(value)
          else setFull(value)
          setGrant(false)
          setPreview(false)
          input.current?.focus()
        }}>
        <Button className="scopeButton" title={scopeLabel}
          aria-label={scopeLabel} aria-expanded={preview}
          onClick={() => { setGrant(false); setPreview(!preview) }}>
          <RiInformationLine /><span>{commission && full ? t('委托范围', 'Scope') :
            commission?.task ? t('对话为演示', 'Demo chat') : t('本机演示', 'Local demo')}</span>
        </Button>
        <Button className="primary send" aria-label={label} title={label} aria-busy={busy}
          disabled={!stop && (busy || reading || empty || composing || needsBrief || full && hasIdeas)} onClick={stop ?? submit}>
          {stop ? <RiStopFill /> : <RiArrowUpLine />}
        </Button>
      </DeskTools>
      {preview && (guest ? <section className="scroll grantInfo stack compact" aria-label={t('授权前核对', 'Review before confirming')}>
        <h3>{t('发送范围与费用', 'Scope and cost')}</h3>
        <p>{t('本机示例免费，内容暂存在当前标签页。保存作品后可继续讨论，委托创作前需确认范围与费用。', 'The local demo is free. Your work stays in this tab until you save it. Save to keep chatting. Review scope and cost before delegating.')}</p>
      </section> : <GrantPreview />)}
      {needsBrief && !hasIdeas && !!inspirations.references.length &&
        <p className="attachmentNote" role="status">{t('请再写一句故事构想。', 'Add a story idea to delegate.')}</p>}
      {full && hasIdeas && <p className="attachmentNote" role="status">{t('灵感仅用于本机讨论，请先切换到「一起构思」。', 'Saved ideas are for local discussion. Switch to Brainstorm to send them.')}</p>}
      {!guest && full && !hasIdeas && grant && !!draft.trim() && !stop && <FullGrant blocked={blocked} hasHistory={hasHistory} close={() => { setGrant(false); input.current?.focus() }}
        started={() => { setFull(false); setGrant(false); started() }} />}
    </div>
    {hint && empty && <small className="disclosure" role="status">{initial ? t('可以先从「给我灵感」挑一句开头。', 'Try picking an opening from Ideas.') : t('先写下你的想法，或选一个创作工具。', 'Write an idea or choose a writing tool.')}</small>}
    {guest && <small className="disclosure">
      {draft.length >= 1100 && draft.length + '/1200　'}
      {project ? t('本机试写仅在当前标签页暂存，关页前请复制正文。', 'Copy your draft before closing this tab.')
        : t('本机样例，无需登录，不调用模型。', 'Local sample. No account or model calls required.')}
    </small>}
    {!guest && full && !hasIdeas && !grant && <small className="disclosure">{t('发送后先核对范围与费用，确认后才开始委托。', 'Review the scope and cost after sending. Writing starts once you confirm.')}</small>}
    {!guest && !full && (draft.trim() || !!inspirations.references.length || preview || fill) && <small className="disclosure">{fill && !scoped
      ? t('讨论不写入正文。授权补章后，每章通过即写入正文。', 'Chat leaves the manuscript untouched. Once authorized, each approved chapter is added automatically.')
      : t('本次讨论不外发、不扣费。关页后已受理的任务会继续。', 'This chat is local and free. Accepted tasks continue after you close the tab.')}</small>}
    {initial && !preview && !grant && <StartPaths pick={pick} example={example}
      shelf={guest && !guest.signed ? undefined : () => open(project?.id, true)} />}
  </div>
}
