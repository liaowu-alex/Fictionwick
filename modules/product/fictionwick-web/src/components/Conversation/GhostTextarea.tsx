import { useLayoutEffect, useRef, useState, type ComponentProps, type RefObject } from 'react'
import { Button, Textarea } from '../../boardui'
import { useLanguage } from '../../i18n'
import { usePreferences } from '../../pages/Profile/preferences'
import { predictContinuation } from './predictContinuation'
import './ghost.css'

type Field = HTMLTextAreaElement
type Props = Omit<ComponentProps<typeof Textarea>, 'ref'> & {
  ref?: RefObject<Field | null>
  context?: string
  suspended?: boolean
  scope?: string
}

function atEnd(field: Field) {
  return !document.hidden && document.activeElement === field && !field.readOnly && !field.disabled &&
    field.selectionStart === field.value.length && field.selectionEnd === field.value.length
}

// Keep the actual value, selection, undo history and IME entirely native.
// Only the preview shares the text area's metrics. It never enters a form field.
function align(field: Field, layer: HTMLDivElement, dismiss: () => void) {
  const oldHeight = field.style.height
  let fitted = ''
  const place = () => {
    const css = getComputedStyle(field)
    for (const name of ['font-family','font-size','font-weight','font-style','font-kerning','letter-spacing',
      'line-height','word-spacing','white-space','overflow-wrap','word-break','text-indent','tab-size','text-align',
      'padding','direction','text-rendering']) layer.style.setProperty(name, css.getPropertyValue(name))
    layer.style.width = field.clientWidth + 'px'
    layer.style.height = 'auto'
    const needed = layer.scrollHeight
    if (needed > field.clientHeight + 1 && field.scrollTop === 0) {
      fitted = needed + field.offsetHeight - field.clientHeight + 'px'
      field.style.height = fitted
    }
    // When the editor has reached its height limit, never offer hidden words.
    if (needed > field.clientHeight + field.scrollTop + 2 || !field.clientWidth) return dismiss()
    layer.style.left = field.offsetLeft + field.clientLeft + 'px'
    layer.style.top = field.offsetTop + field.clientTop + 'px'
    layer.style.height = field.clientHeight + 'px'
    layer.scrollTop = field.scrollTop
  }
  place()
  const observer = new ResizeObserver(place)
  observer.observe(field)
  if (field.parentElement) observer.observe(field.parentElement)
  field.addEventListener('scroll', place)
  return () => {
    observer.disconnect()
    field.removeEventListener('scroll', place)
    if (fitted && field.style.height === fitted) field.style.height = oldHeight
  }
}

export function GhostTextarea({ ref, context, scope, suspended, onChange, onBlur, onSelect, onKeyDown,
  onCompositionStart, onCompositionEnd, ...props }: Props) {
  const fallback = useRef<Field>(null)
  const input = ref ?? fallback
  const layer = useRef<HTMLDivElement>(null)
  const composing = useRef(false)
  const timer = useRef<number>(undefined)
  const [hint, show] = useState<{ prefix: string; tail: string }>()
  const { english, t } = useLanguage()
  const { prefs: { ghost, ghostDelay, sendKey } } = usePreferences()
  const blocked = !ghost || !!(suspended || props.disabled || props.readOnly)
  const tail = !blocked && hint?.prefix === props.value ? hint?.tail : undefined
  // Bind the last word (or final Han characters) to the keycap at narrow widths.
  const last = tail?.match(/(?:[a-zA-Z’'-]+|\p{Script=Han}{1,2})[.。！？，、,!?]*$/u)?.[0] ?? ''

  function clear() {
    clearTimeout(timer.current)
    show(undefined)
  }
  // Only a real edit arms the timer. Restored drafts and example prompts stay quiet.
  function schedule(field: Field) {
    clear()
    if (blocked || composing.current || !atEnd(field) || !field.value.trim()) return
    const prefix = field.value
    timer.current = window.setTimeout(() => {
      if (!atEnd(field) || field.value !== prefix || composing.current) return
      const next = predictContinuation(prefix, context)
      if (english && /\p{Script=Han}/u.test(next)) return
      if (next && (field.maxLength < 0 || prefix.length + next.length <= field.maxLength)) {
        show({ prefix, tail: next })
      }
    }, ghostDelay * 1000)
  }

  useLayoutEffect(() => {
    clear()
    document.addEventListener('visibilitychange', clear)
    window.addEventListener('blur', clear)
    return () => {
      document.removeEventListener('visibilitychange', clear)
      window.removeEventListener('blur', clear)
      clearTimeout(timer.current)
    }
  }, [scope, blocked, ghostDelay])
  useLayoutEffect(() => {
    if (input.current && layer.current && tail) return align(input.current, layer.current, clear)
  }, [input, tail])

  function accept() {
    const field = input.current
    if (!field || !tail || composing.current || !atEnd(field) || field.value !== hint?.prefix) return
    clear()
    // A native insertion is undoable. Some browsers only support range replacement.
    if (!document.execCommand?.('insertText', false, tail) && field.value === hint.prefix) {
      field.setRangeText(tail, field.selectionStart, field.selectionEnd, 'end')
      field.dispatchEvent(new InputEvent('input', { bubbles:true, data:tail, inputType:'insertText' }))
    }
  }

  return <>
    <Textarea {...props} ref={input} aria-autocomplete={ghost ? 'inline' : 'none'}
      onChange={e => { onChange?.(e); schedule(e.currentTarget) }}
      onBlur={e => { clear(); onBlur?.(e) }}
      onSelect={e => { if (!atEnd(e.currentTarget)) clear(); onSelect?.(e) }}
      onCompositionStart={e => { composing.current = true; clear(); onCompositionStart?.(e) }}
      onCompositionEnd={e => { composing.current = false; onCompositionEnd?.(e); schedule(e.currentTarget) }}
      onKeyDown={e => {
        const field = e.currentTarget
        if (tail && !composing.current && !e.nativeEvent.isComposing && atEnd(field) &&
          !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === 'Tab' || e.key === 'Escape')) {
          e.preventDefault()
          e.stopPropagation()
          if (e.key === 'Tab') accept()
          else clear()
          return
        }
        if (!['Shift','Alt','Meta','Control'].includes(e.key)) clear()
        // Leave the unmodified Enter key to the native multiline editor.
        if (e.key === 'Enter' && sendKey === 'mod' && !e.metaKey && !e.ctrlKey) return
        onKeyDown?.(e)
      }} />
    {tail && <div ref={layer} className="ghostText" role="status" aria-live="polite" aria-atomic="true"
      aria-label={t('建议续写' + tail + '，按 Tab 采纳，按 Esc 忽略', 'Suggestion: ' + tail + '. Tab to accept, Escape to dismiss.')}>
      <span aria-hidden="true">{hint?.prefix}</span><wbr /><span className="ghostTail">{tail.slice(0, tail.length - last.length)}</span><span className="ghostEnd">
        <span className="ghostTail">{last}</span><Button type="button" className="ghostAccept" tabIndex={-1}
          aria-label={t('采纳补全', 'Accept suggestion')} onMouseDown={e => e.preventDefault()} onClick={accept}><kbd>Tab</kbd></Button>
      </span>
    </div>}
  </>
}
