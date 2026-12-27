// Offline only. Context selects a motif, but no manuscript text, names or
// attachment contents are ever copied into a suggestion.
const motifs: [RegExp, string, string][] = [
  [/照片|相机|底片|相册|\bphoto\w*/i, '一张旧合照', 'a face cut out of a photograph'],
  [/信封|信件|来信|寄信|邮局|\bletter\b/i, '一封退信', 'a misdirected letter'],
  [/悬疑|秘密|失踪|线索|\bmystery\b/i, '一桩失踪案', 'a missing witness'],
  [/海边|海岸|灯塔|港口|\b(sea|coast|harbor)\b/i, '一座废弃灯塔', 'a dark lighthouse'],
  [/家乡|故乡|母亲|父亲|老家|\bhome\b/i, '一次返乡', 'an unexpected homecoming'],
]

function topic(line: string, context: string, english: boolean) {
  const match = motifs.find(([cue]) => cue.test(line)) ?? motifs.find(([cue]) => cue.test(context))
  if (match) return match[english ? 2 : 1]
  return english ? 'an unlikely reunion' : '一次久别重逢'
}

function chinese(line: string, context: string) {
  const comma = /[，,]$/.test(line) ? '' : '，'
  if (/(?:我想|帮我|我打算)写$/.test(line)) return '一个关于' + topic(line, context, false) + '的故事。'
  if (/关于$/.test(line) && /写|故事|小说|构思/.test(line)) return topic(line, context, false) + '的故事。'
  if (/(?:故事|小说).*讲(?:述的?是|的是)$/.test(line)) return topic(line, context, false) + '。'
  if (/写一[个篇部]$/.test(line)) return '关于' + topic(line, context, false) + '的故事。'
  if (/写一[个篇部]关于[^，。]{1,12}的$/.test(line)) return '故事。'
  if (/写一段$/.test(line)) return '两个人久别重逢的对白。'
  if (/写(?:一个|一段|个)?开头[，,]?$/.test(line)) return comma + '先让人物开口。'
  if (/(?:写得|改得|变得|再|更|更加)$/.test(line)) {
    if (/对白|对话|语气|口吻/.test(line)) return '自然些。'
    if (/结尾|结局|情绪|心理/.test(line)) return '克制些。'
    if (/节奏|冲突|情节/.test(line)) return '紧凑些。'
    if (/写|改|描述|这段|这句/.test(line)) return '具体些。'
  }
  if (/(?:帮我|请你?)把这(?:句|段|一段|一章)(?:话|对白|对话)?$/.test(line)) return '写得更口语化一些。'
  if (/(?:帮我|请你?)(?:续写|继续写|接着写)$/.test(line)) return '下一段，沿用当前视角。'
  if (/(?:续写|改写|润色)(?:一下)?这(?:句|段|一段|一章)(?:话|对白|对话)?$/.test(line)) return '，保留原来的语气。'
  if (/(?:故事|小说|第一章|开头)(?:可以)?从$/.test(line)) return topic(line, context, false) + '写起。'
  if (/(?:我想让|我希望)(?:主角|[他她]|主人公)$/.test(line)) return '在最后一刻改变主意。'
  if (/(?:故事|小说|这一章)的?(?:开头|结尾|结局)(?:能|可以)?$/.test(line)) return '留一点悬念。'
  if (/[写构讲].*(?:故事|小说)[，,]?$/.test(line)) {
    return comma + (/关于|重逢/.test(line) ? '先从一句对白写起。' : '从' + topic(line, context, false) + '写起。')
  }

  // Fiction fragments use the last action as the cue.
  if (/(?:忽然|突然|终于)$/.test(line)) return '听见了自己的名字。'
  if (/(?:推开|打开|拉开)了?(?:那扇|房)?门[，,]?$/.test(line)) return comma + '屋里还亮着灯。'
  if (/(?:窗前|窗边|窗外)[，,]?$/.test(line)) return comma + '街灯一盏盏亮了起来。'
  if (/(?:那天晚上|夜幕降临|天黑了|雨停了)[，,]?$/.test(line)) return comma + '巷口传来一阵车铃声。'
  return ''
}

function english(line: string, context: string) {
  if (/\b(?:want to|help me) write$/i.test(line)) return 'a story about ' + topic(line, context, true) + '.'
  if (/\b(?:story|novel|write) about$/i.test(line)) return topic(line, context, true) + '.'
  if (/\bwrite a(?: short)? story$/i.test(line)) return 'about ' + topic(line, context, true) + '.'
  if (/\b(?:rewrite|edit|revise) (?:this|the) (?:scene|chapter|passage|paragraph)$/i.test(line)) return 'in the same voice.'
  if (/\b(?:dialogue|voice).*\bmore$/i.test(line)) return 'natural.'
  if (/\bopened the door and$/i.test(line)) return 'heard the kettle whistle.'
  if (/\b(?:suddenly|finally)$/i.test(line)) return 'heard a familiar voice.'
  if (/\b(?:that night|the rain stopped),$/i.test(line)) return 'a bicycle bell rang out.'
  return ''
}

// Back off from six words to two. A phrase must have occurred twice before
// this caret, with unanimous next words. Only this unsent draft is sampled.
function repeatedPhrase(prefix: string, latin: boolean) {
  if (typeof Intl.Segmenter !== 'function') return ''
  const segmenter = new Intl.Segmenter(latin ? 'en' : 'zh', { granularity: 'word' })
  const words = Array.from(segmenter.segment(prefix.slice(-2048)), token => token.segment.trim()).filter(Boolean)
  const letters = latin ? /^[a-z]+$/i : /^\p{Script=Han}+$/u
  for (let n = Math.min(6, Math.floor(words.length / 3)); n >= 2; n--) {
    const cue = words.slice(-n)
    if (!cue.every(word => letters.test(word)) || cue.join('').length < (latin ? 6 : 3)) continue
    const hits: number[] = []
    for (let i = n; i < words.length - n; i++) {
      if (cue.every((word, j) => words[i - n + j] === word)) hits.push(i)
    }
    if (hits.length < 2) continue
    const result: string[] = []
    for (let k = 0; k < 3; k++) {
      const next = words[hits[0] + k]
      if (!next || !letters.test(next) || !hits.every(i => i + k < words.length - n && words[i + k] === next)) break
      result.push(next)
    }
    const text = result.join(latin ? ' ' : '')
    if (!text || text.length > (latin ? 24 : 8) || cue.join('').includes(result.join(''))) return ''
    if (latin && /^(?:an?|the|of|in|on|to|at|and)$/i.test(result.at(-1)!)) return ''
    return latin && !/\s$/.test(prefix) ? ' ' + text : text
  }
  return ''
}

export function predictContinuation(prefix: string, context = ''): string {
  const line = prefix.slice(-180).split(/[\r\n。！？!?；;.…]/).pop()!.trim()
  if (line.replace(/[^\p{L}]/gu, '').length < 3 || /不要|别再|不用|\bdon['’]t\b/i.test(line)) return ''
  const latin = /[a-z],?$/i.test(line)
  const predict = latin ? english : chinese
  const hint = context.slice(-600)
  // When the author has already typed part of the next phrase, suggest
  // just the remaining suffix. Prefer the most recent matching cue.
  for (let i = line.length; i >= Math.max(3, line.length - 16); i--) {
    const cue = line.slice(0, i)
    const candidate = predict(cue, hint)
    if (!candidate || cue.toLowerCase().includes(candidate.slice(0, -1).toLowerCase())) continue
    const typed = line.slice(i)
    const next = (latin ? ' ' : '') + candidate
    if (!next.toLowerCase().startsWith(typed.toLowerCase())) continue
    const rest = next.slice(typed.length)
    if (!/\p{L}/u.test(rest)) return ''
    if (/\s$/.test(prefix) && latin && !rest.startsWith(' ')) return ''
    return /\s$/.test(prefix) ? rest.trimStart() : rest
  }
  return repeatedPhrase(prefix, latin)
}
