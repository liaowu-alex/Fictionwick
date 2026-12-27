export type NoteTarget = { id: string; number: number; instruction: string }

const indent = '  '

// A continuation may itself look like a new numbered instruction.
export function numberedText(targets: NoteTarget[]): string {
  return targets.map(t => t.number + '. ' + t.instruction.replaceAll('\n', '\n' + indent)).join('\n')
}

function ordinal(token: string) {
  if (/^[\d０-９]+$/u.test(token)) return Number(token.normalize('NFKC'))
  const digits = '一二三四五六七八九'
  const digit = (s: string) => s ? digits.indexOf(s) + 1 : 0
  if (token.length === 1 && token !== '十') return digit(token)
  const parts = /^([二三四五六七八九])?十([一二三四五六七八九])?$/u.exec(token)
  return parts ? (digit(parts[1]) || 1) * 10 + digit(parts[2]) : NaN
}

const noteHeader = /^\s*(?:第\s*)?([\d０-９]+|[一二三四五六七八九十]+)(?:\s*[处个])?\s*[.．:：、)）][ \t]?/u

// Use the displayed ordinal, not the line index. A note can span several lines.
export function targetAtCaret(text: string, offset: number, targets: NoteTarget[]) {
  const lines = text.split('\n')
  let current: NoteTarget | undefined
  for (const line of lines) {
    if (line.trim() && !(current && line.startsWith(indent))) {
      const header = noteHeader.exec(line)
      const number = header && ordinal(header[1])
      current = targets.find(target => target.number === number)
    }
    if (offset <= line.length) return line.length ? current?.id : undefined
    offset -= line.length + 1
  }
}

export function readNumberedNotes(text: string, targets: NoteTarget[]): { notes: Record<string, string>; error?: string } {
  const original = Object.fromEntries(targets.map(t => [t.id, t.instruction]))
  const fail = (error: string) => ({ notes: original, error })
  const allowed = new Map(targets.map(t => [t.number, t]))
  const notes = { ...original }
  const seen = new Set<number>()
  let current: NoteTarget | undefined
  const lines = text.split(/\r?\n/)
  for (const [index, line] of lines.entries()) {
    if (!line) continue
    if (current && line.startsWith(indent)) {
      notes[current.id] += '\n' + line.slice(indent.length)
    } else {
      if (!line.trim()) continue
      const header = noteHeader.exec(line)
      const number = header ? ordinal(header[1]) : NaN
      if (!header || !Number.isSafeInteger(number) || number < 1) {
        return fail('第 ' + (index + 1) + ' 行请用「1. 意见」这样的格式，续行缩进两格。')
      }
      current = allowed.get(number)
      if (!current) return fail('第 ' + number + ' 处未勾选或不存在，请核对编号。')
      if (seen.has(number)) return fail('第 ' + number + ' 处重复了，请合并意见。')
      seen.add(number)
      notes[current.id] = line.slice(header[0].length)
    }
    if (notes[current.id].length > 1200) return fail('第 ' + current.number + ' 处的意见请控制在 1200 字以内。')
  }
  if (!seen.size) return fail('请按选段编号逐行填写，如「1. 语气更自然」。')
  return { notes }
}
