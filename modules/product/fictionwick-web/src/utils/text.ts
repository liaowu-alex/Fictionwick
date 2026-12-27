import type { Chapter } from '../types/workspace'

export function count(text: string) {
  return text.replace(/\s/g, '').length
}

export function lengthOf(chapters: Chapter[]) {
  return chapters.reduce((sum, c) => sum + count(c.body), 0)
}

// Already revised chapters consume their actual lengths. Unrevised ones
// still contain the initial text, which only breaks ties for spare units.
export function revisionTargets(goal: number, chapters: Chapter[], done: number) {
  const remaining = chapters.slice(done)
  if (!remaining.length) return []
  const budget = Math.max(0, goal - lengthOf(chapters.slice(0, done)))
  const targets = remaining.map(() => Math.floor(budget / remaining.length))
  const shortest = remaining.map((c, i) => ({ length: count(c.body), i }))
    .sort((a, b) => a.length - b.length || a.i - b.i)
  for (const { i } of shortest.slice(0, budget % remaining.length)) targets[i]++
  return targets
}

// HTML textarea offsets count CRLF as one LF. The saved chapter retains both code units.
export function savedOffset(body: string, offset: number) {
  let raw = offset
  for (const match of body.matchAll(/\r\n/g)) {
    if (match.index >= raw) break
    raw++
  }
  return raw
}

export function segmentContext(body: string, start: number, end: number) {
  const left = body.slice(0, start)
  const right = body.slice(end)
  return {
    before: left.slice(Math.max(left.lastIndexOf('\r'), left.lastIndexOf('\n')) + 1),
    after: right.split(/[\r\n]/, 1)[0],
  }
}

export function netTarget(goal: number, chapters: Chapter[], target: string, planned: number) {
  const others = chapters.filter(c => c.id !== target && count(c.body))
  const left = Math.max(chapters.length, planned) - others.length
  const share = Math.round((goal - lengthOf(others)) / left)
  return Math.max(0, share - count(chapters.find(c => c.id === target)?.body ?? ''))
}
