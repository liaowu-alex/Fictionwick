// Numbering belongs to the order in the current revision. Strip it for display
// only, and only at a boundary ("第一章的最后一页" is a title in its own right).
const ordinal = /^(?:第\s*[\d０-９一二三四五六七八九十百千两零〇]+\s*章|chapter\s+\d+)(?:\s*[·：:、.．—–-]\s*|\s+|$)/iu

export function chapterName(title: string, body: string): string {
  const name = title.trim().replace(ordinal, '')
  if (name) return name

  // Prefer a complete, short opening phrase to an arbitrary slice of a sentence.
  // Keep this local and deterministic so a trial has the same name after login.
  const phrases = body.slice(0, 320).split(/[\n\r。！？…，；：,.!?:;]+/u, 8)
    .map(line => line.trim().replace(ordinal, '').replace(/^[“‘「『"]+|[”’」』"]+$/gu, '').trim())
    .filter(line => /[\p{L}\p{N}]/u.test(line))
  const brief = phrases.find(line => /^.{3,14}$/u.test(line))
  if (brief) return brief
  if (!phrases.length) return 'Untitled chapter'
  const first = Array.from(phrases[0])
  return first.length > 14 ? first.slice(0, 13).join('').trimEnd() + '…' : phrases[0]
}
