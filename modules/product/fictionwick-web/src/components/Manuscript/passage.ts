import type { Span } from '../../types/workspace'

export interface Sentence {
  start: number
  end: number
}

// Keep source coordinates in UTF-16. Trimming finds button destinations only,
// never removes punctuation, spaces or paragraph breaks from the actual range.
export function sentences(body: string): Sentence[] {
  const result: Sentence[] = []
  const parts = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh', { granularity: 'sentence' }).segment(body)
    : Array.from(body.matchAll(/[^。！？!?\r\n]+[。！？!?]*[”’」』）】]*/gu),
      m => ({ index: m.index, segment: m[0] }))
  for (const { index, segment } of parts) {
    if (!segment.trim()) continue
    result.push({
      start: index + segment.length - segment.trimStart().length,
      end: index + segment.trimEnd().length,
    })
  }
  return result
}

export function adjacent(body: string, parts: Sentence[], span: Span) {
  const left = parts.findLast(s => s.start < span.start)
  const right = parts.find(s => s.end > span.end)
  return {
    left: left && {
      label: left.end > span.start ? '补到句首' : '前一句',
      paragraph: /[\r\n]/.test(body.slice(left.start, span.start)),
      span: { ...span, start: left.start, text: body.slice(left.start, span.end) },
    },
    right: right && {
      label: right.start < span.end ? '补到句尾' : '后一句',
      paragraph: /[\r\n]/.test(body.slice(span.end, right.end)),
      span: { ...span, end: right.end, text: body.slice(span.start, right.end) },
    },
  }
}

// The inverse of savedOffset. Native text controls normalize CRLF to one LF.
export function viewOffset(body: string, raw: number) {
  return body.slice(0, raw).replace(/\r\n/g, '\n').length
}

// Only flag a new, literal repetition at a splice. Intentional echoes stay the author's call.
function repeated(left: string, right: string) {
  const last = left.trimEnd().slice(-1)
  if (/[，。；：、,]/u.test(last) && right.trimStart().startsWith(last)) return last
  const a = left.slice(-80).replace(/[\s\p{P}]+$/u, '').match(/[\p{L}\p{N}]+$/u)?.[0] ?? ''
  const b = right.slice(0,80).replace(/^[\s\p{P}]+/u, '')
  const tail = Array.from(a).slice(-24)
  while (tail.length >= 4) {
    if (b.startsWith(tail.join(''))) return tail.join('')
    tail.shift()
  }
}

export function joinNote(before: string, original: string, text: string, after: string) {
  if (text === original) return
  const existing = [repeated(before, original), repeated(original, after)]
  const next = text ? [repeated(before, text), repeated(text, after)] : [repeated(before, after)]
  const echo = next.find(value => value && !existing.includes(value))
  if (echo) return '衔接处连续出现两次「' + echo + '」，请确认是否要保留。'
}
