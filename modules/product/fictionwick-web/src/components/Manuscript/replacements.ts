// All coordinates refer to one immutable chapter. Never locate a repeated phrase by searching for it.
export interface Place { start: number; end: number }
export interface Replacement extends Place { text: string }

export function intersect(a: Place, b: Place) {
  return a.start < b.end && b.start < a.end
}

export function splicePassages(body: string, changes: Replacement[]) {
  const chunks: string[] = []
  let offset = 0
  for (const { start, end, text } of changes) {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      start < offset || start >= end || end > body.length ||
      /[\ud800-\udfff]/u.test(body.slice(start, end)) || /[\ud800-\udfff]/u.test(text)) return
    chunks.push(body.slice(offset, start), text)
    offset = end
  }
  return chunks.join('') + body.slice(offset)
}

// Map only proven untouched marks, using the exact same edits as the preview.
export function translatePlace(place: Place, changes: Replacement[]) {
  let delta = 0
  for (const change of changes) {
    if (intersect(place, change)) return
    if (change.end <= place.start) delta += change.text.length - (change.end - change.start)
  }
  return { start: place.start + delta, end: place.end + delta }
}

// A native edit is anchored at the caret, not at the first occurrence of its text.
// Keep the common suffix after that caret first (e.g. removing one of two identical words).
export function typingChange(before: string, after: string, caret: number): Replacement {
  let end = before.length, tail = after.length
  while (tail > caret && end && before[end - 1] === after[tail - 1]) { end--; tail-- }
  let start = 0
  while (start < end && start < tail && before[start] === after[start]) start++
  return { start, end, text: after.slice(start, tail) }
}
