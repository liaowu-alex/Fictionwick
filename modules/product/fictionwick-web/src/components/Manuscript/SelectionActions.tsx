import { useLanguage } from '../../i18n'
import { Button, NumberPin } from '../../boardui'
import { useEffectEvent, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import type { Place } from './replacements'
import type { Span } from '../../types/workspace'
import type { Pin } from '../../stores/passagePins'
import { passageState, type PassagePlan } from '../Conversation/planPassages'
import { viewOffset } from './passage'

// A textarea has no DOM Range. Measure the wrapped text in an invisible,
// short-lived mirror using the editor's typography, including the loaded font.
function anchor(field: HTMLTextAreaElement, spans: Place[], withPins = false) {
  const style = getComputedStyle(field)
  const mirror = document.createElement('div')
  Object.assign(mirror.style, {
    position: 'fixed', visibility: 'hidden', top: '0px', left: '0px', pointerEvents: 'none',
    width: field.clientWidth === field.offsetWidth ? style.width : field.clientWidth + 'px',
    fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight, lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing, wordSpacing: style.wordSpacing, padding: style.padding,
    whiteSpace: style.whiteSpace, textWrap: style.textWrap, overflowWrap: style.overflowWrap,
    wordBreak: style.wordBreak, tabSize: style.tabSize,
  })
  const text = document.createTextNode(field.value)
  mirror.append(text)
  document.body.append(mirror)
  try {
    const range = document.createRange()
    const groups = spans.map(({ start, end }) => {
      range.setStart(text, Math.min(start, text.length))
      range.setEnd(text, Math.min(end, text.length))
      return Array.from(range.getClientRects())
    })
    const starts: (DOMRect | undefined)[] = []
    let leading = 0
    if (withPins) {
      // Place the tip over the first glyph, even for a range that wraps. A
      // previous blank line already leaves room, so don't open up short prose.
      const line = parseFloat(style.lineHeight)
      range.selectNodeContents(text)
      const lines = Array.from(range.getClientRects()).filter(r => r.width > 0)
      for (const { start, end } of spans) {
        const offset = Math.min(start, text.length)
        const char = text.data.codePointAt(offset) ?? 0
        range.setStart(text, offset)
        range.setEnd(text, Math.min(text.length, end, offset + (char > 0xffff ? 2 : 1)))
        const first = Array.from(range.getClientRects()).find(r => r.width > 0) ??
          groups[starts.length].find(r => r.width > 0)
        starts.push(first)
        if (!first) continue
        const previous = lines.find(r => Math.abs(first.top - r.top - line) < line / 3)
        if (previous) leading = Math.max(leading, Math.ceil(Math.max(first.height, previous.height)) + 26)
      }
    }
    const rects = groups.flat()
    const first = rects[0] ?? range.getBoundingClientRect()
    // The first line has a heading above it. Measure the whole line, including
    // unselected text, before using any empty space beside it.
    let lineRight = 0
    if (!withPins && field.closest('.proposalField') && first.top < parseFloat(style.lineHeight)) {
      const newline = text.data.indexOf('\n')
      range.setStart(text, 0)
      range.setEnd(text, newline < 0 ? text.length : newline)
      const line = Array.from(range.getClientRects()).filter(r => r.width > 0)
      if (line.length && line.every(r => Math.abs(first.top - r.top) < 2)) {
        lineRight = Math.max(...line.map(r => r.right))
      }
    }
    return { groups, starts, leading, lineRight, x: first.left + first.width / 2, y: first.top, end: rects[rects.length - 1]?.bottom ?? first.bottom }
  } finally { mirror.remove() }
}

export function locatePassage(field: HTMLTextAreaElement, body: string, span: Span) {
  const box = field.closest('.manuscript')!
  field.focus({ preventScroll: true })
  field.setSelectionRange(viewOffset(body, span.start), viewOffset(body, span.end))
  scrollToText(field, box, field.selectionStart, field.selectionEnd, true)
}

// Changes in the discussion must not select text or take the caret out of a note.
export function revealPassage(field: HTMLTextAreaElement, body: string, span: Place) {
  scrollToText(field, field.closest('.manuscript')!, viewOffset(body, span.start), viewOffset(body, span.end), false)
}

function scrollToText(field: HTMLTextAreaElement, box: Element, start: number, end: number, center: boolean) {
  const { y, end: bottom } = anchor(field, [{ start, end }])
  const padding = 24
  if (field.scrollHeight > field.clientHeight + 1 && (center || y < field.scrollTop + padding ||
      bottom > field.scrollTop + field.clientHeight - padding)) field.scrollTop = y - field.clientHeight / 3
  const top = field.getBoundingClientRect().top + y - field.scrollTop - box.getBoundingClientRect().top
  if (center || top < padding || top + bottom - y > box.clientHeight - padding) {
    box.scrollTop += top - box.clientHeight / 3
  }
}

// Coordinates are local to the field. Keep the bottom centre fixed on
// the glyph when adjacent single-character annotations need smaller heads.
function positionNumbers(box: HTMLElement, starts: (DOMRect | undefined)[], field: HTMLTextAreaElement) {
  const buttons = Array.from(box.querySelectorAll('button'))
  const width = buttons[0]?.offsetWidth || 18
  const height = buttons[0]?.offsetHeight || 22
  const centers = starts.map(r => r ? r.left + r.width / 2 - field.scrollLeft : 0)
  for (const [i, button] of buttons.entries()) {
    const r = starts[i]
    if (!r) { button.style.visibility = 'hidden'; continue }
    const bottom = r.top - field.scrollTop - 2
    let size = width
    for (const j of [i - 1, i + 1]) {
      const near = starts[j]
      if (near && Math.abs(near.top - r.top) < 2) size = Math.min(size, Math.abs(centers[j] - centers[i]) - .5)
    }
    const scale = Math.max(1, size) / width
    button.style.visibility = bottom < -height || bottom >= field.clientHeight ? 'hidden' : 'visible'
    button.style.top = bottom - height + 'px'
    button.style.left = centers[i] - width / 2 + 'px'
    button.style.transform = scale < 1 ? 'scale(' + scale + ')' : ''
  }
}

// Preserve the real editable textarea, even for highlighted text. Only a click
// that leaves the native selection collapsed can open a note.
export function PassageInk({ editor, span, body, pins, active, group, pick, orders }: {
  orders?: Record<string, number>
  editor: RefObject<HTMLTextAreaElement | null>; span?: Span; body: string; pins?: Pin[]
  active?: string; group?: PassagePlan; pick?: (id: string) => void
}) {
  const { t } = useLanguage()
  const layer = useRef<HTMLDivElement>(null)
  const badges = useRef<HTMLDivElement>(null)
  const open = useEffectEvent((id: string) => pick?.(id))
  const numbered = !!pins
  useLayoutEffect(() => {
    const field = editor.current
    if (!numbered || !field) return
    return () => { field.style.removeProperty('--pin-leading') }
  }, [editor, numbered])
  useLayoutEffect(() => {
    const field = editor.current
    const ink = layer.current
    if (!ink || !field) return
    const sheet = field.closest<HTMLElement>('.passageEditor')!
    const numbers = badges.current
    const ranges = span ? [span] : pins ?? []
    const offsets = body.includes('\r') ? ranges.map(({ start, end }) => ({
      start: viewOffset(body, start), end: viewOffset(body, end),
    })) : ranges
    const update = () => {
      if (!field.clientWidth) return
      let layout = anchor(field, offsets, !!numbers)
      if (numbers) {
        const next = layout.leading ? layout.leading + 'px' : ''
        if (field.style.getPropertyValue('--pin-leading') !== next) {
          // Keep the passage being annotated in view when changing leading
          // partway down a long manuscript. Don't move the editing caret.
          const top = sheet.getBoundingClientRect().top - field.getBoundingClientRect().top + field.scrollTop
          const oldLine = parseFloat(getComputedStyle(field).lineHeight)
          field.style.setProperty('--pin-leading', next)
          const line = parseFloat(getComputedStyle(field).lineHeight)
          if (top > 0) sheet.scrollTop += (line - oldLine) * (top / oldLine)
          layout = anchor(field, offsets, true)
        }
      }
      const bounds = field.getBoundingClientRect()
      const outer = sheet.getBoundingClientRect()
      const { groups, starts } = layout
      const frame = { top: bounds.top - outer.top + sheet.scrollTop + 'px',
        left: bounds.left - outer.left + 'px', width: field.clientWidth + 'px', height: field.clientHeight + 'px' }
      Object.assign(ink.style, frame)
      if (numbers) {
        Object.assign(numbers.style, frame)
        positionNumbers(numbers, starts, field)
      }
      groups.forEach((rects, index) => {
        ink.children[index].replaceChildren(...rects.filter(r => r.width > 0).map(r => {
          const stroke = document.createElement('i')
          if (pins) stroke.dataset.pin = pins[index].id
          Object.assign(stroke.style, { top: r.y - field.scrollTop + 'px', left: r.x - field.scrollLeft + 'px',
            width: r.width + 'px', height: r.height + 'px' })
          return stroke
        }))
      })
    }
    let pending: number | undefined
    const cancel = () => window.clearTimeout(pending)
    const click = (event: MouseEvent) => {
      if (event.detail !== 1 || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
        field.selectionStart !== field.selectionEnd) return
      for (const mark of ink.querySelectorAll<HTMLElement>('i[data-pin]')) {
        const r = mark.getBoundingClientRect()
        if (event.clientX < r.left || event.clientX >= r.right || event.clientY < r.top || event.clientY >= r.bottom) continue
        const id = mark.dataset.pin!
        // Leave time for native double-click selection or immediate typing.
        pending = window.setTimeout(() => {
          if (field === document.activeElement && field.selectionStart === field.selectionEnd) open(id)
        }, 180)
        break
      }
    }
    if (pins) {
      field.addEventListener('click', click)
      field.addEventListener('pointerdown', cancel)
      field.addEventListener('keydown', cancel)
      field.addEventListener('blur', cancel)
    }
    const resize = new ResizeObserver(update)
    resize.observe(field)
    resize.observe(sheet)
    // Short chapters keep the same minimum height even as the lines rewrap.
    const desk = sheet.closest('[data-reading-size]')
    const size = new MutationObserver(update)
    if (desk) size.observe(desk, { attributes: true, attributeFilter: ['data-reading-size'] })
    size.observe(document.documentElement, { attributes: true, attributeFilter: ['data-display-scale'] })
    document.fonts.addEventListener('loadingdone', update)
    field.addEventListener('scroll', update)
    update()
    return () => {
      cancel()
      field.removeEventListener('click', click)
      field.removeEventListener('pointerdown', cancel)
      field.removeEventListener('keydown', cancel)
      field.removeEventListener('blur', cancel)
      resize.disconnect()
      size.disconnect()
      document.fonts.removeEventListener('loadingdone', update)
      field.removeEventListener('scroll', update)
    }
  }, [editor, span, body, pins])
  const marks = pins?.map(pin => ({ id: pin.id, ...passageState(pin, group) }))
  return <>
    <div className={pins ? 'passageInk pinnedInk' : 'passageInk'} aria-hidden ref={layer}>
      {marks ? marks.map(({ id, mode, skip, omit }) =>
        <span key={id} data-active={active === id} data-mode={mode} data-skip={skip} data-omit={omit} />) : <span />}
    </div>
    {marks && <div className="pinNumbers" ref={badges}>
      {marks.map(({ id, mode, skip, omit }, index) => {
        const number = orders?.[id] ?? index + 1
        const kind = mode === 'auto' ? t('待处理', 'Pending') : mode === 'discuss' ? t('讨论', 'Discuss') : t('改写', 'Rewrite')
        const label = t('查看第 ', 'View mark ') + number + t(' 处', ' · ') + kind +
          (skip ? t('（暂缓）', ' (deferred)') : omit ? t('（本次不发）', ' (omitted)') : '')
        return <Button type="button" key={id} className="pinBadge" data-pin={id} data-number={number}
          data-mode={mode} data-active={id === active} data-skip={skip} data-omit={omit}
          title={label} aria-label={label} aria-current={active === id ? 'true' : undefined}
          onMouseDown={e => e.preventDefault()} onClick={() => pick?.(id)}>
          <NumberPin>{number}</NumberPin>
        </Button>
      })}
    </div>}
  </>
}

export function SelectionActions({ editor, span, close, children }: {
  editor: RefObject<HTMLTextAreaElement | null>; span: Span; close: () => void; children: ReactNode
}) {
  const { t } = useLanguage()
  const toolbar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const field = editor.current
    const menu = toolbar.current
    if (!field || !menu) return
    const pane = menu.parentElement!
    const scroll = pane.closest<HTMLElement>('.manuscript') ?? pane
    const selection = () => anchor(field, [{ start: field.selectionStart, end: field.selectionEnd }])
    let point = selection()
    function place() {
      const bounds = pane.getBoundingClientRect()
      const fieldBounds = field!.getBoundingClientRect()
      const height = menu!.offsetHeight
      const offset = fieldBounds.top - bounds.top - field!.scrollTop
      const above = offset + point.y - height - 14
      const below = offset + point.end + 14
      const clip = scroll.getBoundingClientRect()
      const min = clip.top - bounds.top + 6
      const max = clip.bottom - bounds.top - height - 6
      const beside = fieldBounds.left - bounds.left + point.lineRight + 12
      const useSide = point.lineRight > 0 && beside + menu!.offsetWidth <= pane.clientWidth - 8
      const top = useSide ? offset + point.y + (point.groups[0][0]?.height ?? 0) / 2 - height / 2
        : above >= min ? above : below <= max ? below : min
      menu!.style.visibility = offset + point.end < min || offset + point.y > max + height ? 'hidden' : 'visible'
      const left = useSide ? beside : fieldBounds.left - bounds.left + point.x - menu!.offsetWidth / 2
      menu!.style.top = pane.scrollTop + Math.max(min, Math.min(top, max)) + 'px'
      menu!.style.left = Math.max(8, Math.min(left, pane.clientWidth - menu!.offsetWidth - 8)) + 'px'
    }
    const reflow = () => { point = selection(); place() }
    const resize = new ResizeObserver(reflow)
    resize.observe(pane)
    resize.observe(scroll)
    resize.observe(field)
    resize.observe(menu)
    document.fonts.addEventListener('loadingdone', reflow)
    scroll.addEventListener('scroll', place)
    field.addEventListener('scroll', place)
    place()
    return () => {
      resize.disconnect()
      document.fonts.removeEventListener('loadingdone', reflow)
      scroll.removeEventListener('scroll', place)
      field.removeEventListener('scroll', place)
    }
  }, [editor, span])

  return <div ref={toolbar} className="selectionActions" role="group" aria-label={t('选段操作', 'Passage actions')}
      onMouseDown={event => event.preventDefault()}
      onKeyDown={e => { if (e.key === 'Escape') { editor.current?.focus({ preventScroll: true }); close() } }}>
    {children}
  </div>
}
