// Offsets in the editor are UTF-16. Inside each edit compare grapheme clusters,
// so e.g. changing a skin tone never leaves a detached modifier on the page.
export interface RevisionRange { start: number; end: number; text: string }
type Part = { kind: 'same' | 'add' | 'remove'; text: string }
export type RevisionPart = Part & { change?: number }

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : undefined
function letters(text: string) {
  return segmenter ? Array.from(segmenter.segment(text), s => s.segment) : Array.from(text)
}

function boundary(text: string, segments: Intl.Segments | undefined, offset: number) {
  if (offset === 0 || offset === text.length) return true
  return segments ? segments.containing(offset)?.index === offset : !/[\udc00-\udfff]/.test(text[offset])
}

// A saved selection resolves ambiguity in repeated words. Trust it only if the
// complete set of replacements reproduces the target, including all gaps.
function verified(before: string, after: string, ranges: readonly RevisionRange[]) {
  const from = segmenter?.segment(before)
  const to = segmenter?.segment(after)
  const sorted = [...ranges].sort((a, b) => a.start - b.start)
  let x = 0, y = 0
  for (const { start, end, text } of sorted) {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < x ||
      end < start || end > before.length || typeof text !== 'string') return
    if (!after.startsWith(before.slice(x, start), y)) return
    y += start - x
    if (!after.startsWith(text, y) || !boundary(before, from, start) || !boundary(before, from, end) ||
      !boundary(after, to, y) || !boundary(after, to, y + text.length)) return
    x = end
    y += text.length
  }
  if (before.slice(x) === after.slice(y)) return sorted
}

// Myers' shortest edit path. On row d, column k has k deletions and d-k
// insertions. Store only the furthest source index on each such diagonal.
function insertAt(previous: Int32Array, k: number) {
  return k === 0 || (k < previous.length && previous[k - 1] < previous[k])
}

function matchingRuns(a: string[], b: string[]) {
  const rows: Int32Array[] = []
  // Cap the trace at ~2 MiB, even for unrelated imported manuscripts.
  const limit = Math.min(1024, a.length + b.length)
  if (Math.abs(a.length - b.length) > limit) return
  for (let d = 0; d <= limit; d++) {
    const prev = rows[d - 1]
    const row = new Int32Array(d + 1)
    rows.push(row)
    for (let k = 0; k <= d; k++) {
      let x = !d ? 0 : insertAt(prev, k) ? prev[k] : prev[k - 1] + 1
      let y = x + d - 2 * k
      while (x < a.length && y < b.length && a[x] === b[y]) { x++; y++ }
      row[k] = x
      if (x !== a.length || y !== b.length) continue

      // Trace backwards, collecting unchanged runs instead of copying one
      // string per character. The common prefix was already trimmed.
      const runs: { x: number; y: number; length: number }[] = []
      for (let step = d; step > 0; step--) {
        const prior = rows[step - 1]
        const insert = insertAt(prior, k)
        if (!insert) k--
        const length = x - prior[k] - (insert ? 0 : 1)
        if (length) runs.push({ x: x - length, y: y - length, length })
        x = prior[k]
        y = x + step - 1 - 2 * k
      }
      return runs.reverse()
    }
  }
}

// Beyond the edit budget, keep longer verbatim passages rather than marking
// the entire chapter. Each candidate position is indexed and skipped at most
// once. Short, ambiguous gaps remain a single replacement.
function longRuns(a: string[], b: string[]) {
  const size = 8
  const anchors = new Map<string, number[]>()
  for (let y = b.length - size; y >= 0; y--) {
    const key = b.slice(y, y + size).join('')
    const positions = anchors.get(key)
    if (positions) positions.push(y)
    else anchors.set(key, [y])
  }
  const runs = []
  let next = 0
  for (let x = 0; x + size <= a.length && next + size <= b.length; x++) {
    const positions = anchors.get(a.slice(x, x + size).join(''))
    if (!positions) continue
    while (positions.length && positions[positions.length - 1] < next) positions.pop()
    const y = positions.pop()
    if (y === undefined) continue
    let length = 0
    while (x + length < a.length && a[x + length] === b[y + length]) length++
    if (length < size) continue
    runs.push({ x, y, length })
    x += length - 1
    next = y + length
  }
  return runs
}

// Changed regions always read as original words followed by their replacement.
function compare(before: string, after: string, emit: (kind: Part['kind'], text: string) => void) {
  if (before === after) return emit('same', before)
  if (!before || !after) return before ? emit('remove', before) : emit('add', after)
  const left = letters(before), right = letters(after)
  let start = 0, l = left.length, r = right.length
  while (start < l && start < r && left[start] === right[start]) start++
  while (l > start && r > start && left[l - 1] === right[r - 1]) { l--; r-- }
  emit('same', left.slice(0, start).join(''))
  const a = left.slice(start, l), b = right.slice(start, r)
  const runs = a.length && b.length ? matchingRuns(a, b) ?? longRuns(a, b) : []
  let x = 0, y = 0
  for (const run of runs) {
    emit('remove', a.slice(x, run.x).join(''))
    emit('add', b.slice(y, run.y).join(''))
    x = run.x + run.length
    y = run.y + run.length
    emit('same', a.slice(run.x, x).join(''))
  }
  emit('remove', a.slice(x).join(''))
  emit('add', b.slice(y).join(''))
  emit('same', left.slice(l).join(''))
}

export function diffText(before: string, after: string, ranges?: readonly RevisionRange[]): Part[] {
  if (before === after) return before ? [{ kind: 'same', text: before }] : []
  const parts: Part[] = []
  function emit(kind: Part['kind'], text: string) {
    if (!text) return
    const last = parts.at(-1)
    if (last?.kind === kind) last.text += text
    else parts.push({ kind, text })
  }
  const edits = ranges?.length && verified(before, after, ranges)
  if (edits) {
    let offset = 0
    for (const { start, end, text } of edits) {
      emit('same', before.slice(offset, start))
      compare(before.slice(start, end), text, emit)
      offset = end
    }
    emit('same', before.slice(offset))
  } else compare(before, after, emit)
  return parts
}

export function revisionParts(before: string, after: string, ranges?: readonly RevisionRange[]): RevisionPart[] {
  let change = 0
  // A marked passage is one review stop even if several words changed.
  // Do not coalesce adjacent selections (two deletions may touch).
  const edits = ranges?.length && before !== after && verified(before, after, ranges)
  if (edits) {
    const result: RevisionPart[] = []
    let offset = 0
    for (const { start, end, text } of edits) {
      if (start > offset) result.push({ kind: 'same', text: before.slice(offset, start) })
      const original = before.slice(start, end)
      if (text !== original) change++
      compare(original, text, (kind, value) => {
        if (value) result.push(kind === 'same' ? { kind, text: value } : { kind, text: value, change })
      })
      offset = end
    }
    if (offset < before.length) result.push({ kind: 'same', text: before.slice(offset) })
    return result
  }
  return diffText(before, after).map((part, index, parts) => {
    if (part.kind === 'same') return part
    if (!index || parts[index - 1].kind === 'same' || parts[index - 1].kind === 'add') change++
    return { ...part, change }
  })
}
