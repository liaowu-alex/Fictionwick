export type TextFile = { name: string; text: string }
export type ImportedChapter = { title: string; body: string }

// Same chapter-number alphabet as the source inspector. No manuscript has to
// enter a source batch or grant analysis permissions to be opened for editing.
const numbered = /^(第[ \t]*[0-9０-９〇零一二三四五六七八九十百千万两]+[ \t]*[章回节]|chapter\s+(\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b)/i
const fileTitle = (file: TextFile) => file.name.replace(/\.(txt|md)$/i, '').trim()

export function storyPreview(file: TextFile, fallback: string, preface: string) {
  const { text } = file
  const top = /^\s*(?:#[ \t]+([^\n]+)|《([^》\n]+)》[ \t]*)\n/.exec(text)
  const startTitle = (top?.[1] ?? top?.[2])?.trim()
  const isHeading = startTitle && numbered.test(startTitle)
  const title = !isHeading && startTitle ? startTitle : fileTitle(file)
  const content = !isHeading && top && startTitle ? text.slice(top[0].length) : text
  const chapters: ImportedChapter[] = []
  let cursor = 0
  let heading = ''
  for (const line of content.matchAll(/^[ \t　]*(?:#{1,6}[ \t]*|第|chapter[ \t])[^\n]*/gim)) {
    const clean = line[0].trim()
    const name = clean.replace(/^#{1,6}[ \t]*/, '').trim()
    if (!name || !numbered.test(name) && !/^#{1,6}[ \t]/.test(clean)) continue
    let end = line.index
    while (end > cursor && content[end - 1] === '\n') end--
    const body = content.slice(cursor, end)
    if (heading || body.trim()) chapters.push({ title: heading || preface, body })
    cursor = line.index + line[0].length
    heading = name
    while (content[cursor] === '\n') cursor++
  }
  const body = content.slice(cursor)
  if (heading || body.trim()) chapters.push({ title: heading || fallback, body })
  const whole = { title: fallback, body: text }
  return { title, chapters, whole, detected: !!heading || content !== text }
}

export function ideaSegments(text: string, split: boolean) {
  const pieces = split ? text.split(/\n(?:[ \t　]*\n)+/) : [text]
  return pieces.map(piece => piece.trim()).filter(Boolean)
}

export function skillPreview(file: TextFile) {
  const header = /^\s*#[ \t]+([^\n]+)\n/.exec(file.text)
  return {
    name: header?.[1].trim() || fileTitle(file),
    prompt: file.text.slice(header?.[0].length ?? 0).trim(),
  }
}
