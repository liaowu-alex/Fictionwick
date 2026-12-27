export type SpokenTarget = {
  id: string; number: number; text: string; mode: 'edit' | 'discuss'; instruction: string; skip: boolean; automatic?: boolean
}
type Note = Pick<SpokenTarget, 'id' | 'instruction' | 'mode'>
type Classify = (instruction: string) => SpokenTarget['mode'] | undefined
type Result = { items: Note[]; error?: string }
type Subject = number[] | 'all' | 'rest'
type Reference = { at: number; end: number; subject: Subject; prefix: string }

const fail = (error: string): Result => ({ items: [], error })
const clarify = '这条意见对应哪一处？可以说「第二处改得自然一点」或「这几处都改」。'

// Keep replacements and quoted story text opaque. In particular, “第二处为什么”
// inside a literal replacement is neither a new target nor a discussion request.
const quote = /「[^」]*」|『[^』]*』|“[^”]*”|"[^"]*"/gu
const mask = (text: string) => text.replace(quote, literal => '◌'.repeat(literal.length))
const digitToken = /[\d０-９一二三四五六七八九十两]/u
const numeral = new RegExp(digitToken.source + '+', 'u')
function numberOf(token: string) {
  const raw = token.match(numeral)?.[0]?.normalize('NFKC').replace('两', '二') ?? ''
  if (/^\d+$/.test(raw)) return Number(raw)
  const digit = (s?: string) => s ? '一二三四五六七八九'.indexOf(s) + 1 : 0
  if (raw.length === 1 && raw !== '十') return digit(raw)
  const parts = /^([一二三四五六七八九])?十([一二三四五六七八九])?$/u.exec(raw)
  return parts ? (digit(parts[1]) || 1) * 10 + digit(parts[2]) : NaN
}

const marker = new RegExp([
  '第\\s*' + numeral.source + '(?:\\s*(?:处|个地方|个标记|个|句话|句|条|点|项|号|段))?',
  '最后(?:一)?(?:个地方|个标记|个|句话|句|条|点|项|处)',
  '[#＃]\\s*' + numeral.source,
  '(?<!' + digitToken.source + ')' + numeral.source + '\\s*(?:处|号|[:：、)）]|[.．](?![0-9０-９]))',
  '(?<![0-9０-９])[0-9０-９]+(?=改|换|删|想问|问一下|讨论|先|不要|只|为什么|和第?)',
  '这(?:些|几|[一二三四五六七八九十两0-9０-９]+)(?:个地方|个标记|处|个|句|段|条|点)?',
  '所有(?:选段|标记|地方)|全部|(?:其余|其[它他])(?:的)?|都|统一|◌+',
].join('|'), 'gu')
const links = /^(?:和|跟|以及|还有|及|与|、|,|，)$/u
const lead = /(?:^|[，。！？；,;!?\n])([\t ]*(?:(?:首先|然后|那|至于|另外|还有|再说|我觉得|关于|为什么|怎么|能不能|请|麻烦|帮我|我想|把|对|给|先|就|只|改写|改|讨论(?:一下)?|问(?:一下)?|删掉|删除|润色|别改|不要改|不改|别动|不要动|不动|保留)\s*)*)$/u
const filler = /^(?:(?:嗯|呃|好|我觉得|我想|请|帮我|麻烦|那个|就是|然后|还有|另外|[，,。\s：:])*)$/u
const trim = (text: string) => text.replace(/^[\s.:：．、,，)）]+|[\s,，;；、]+$/gu, '')

function readReferences(text: string, targets: SpokenTarget[]): Reference[] | string {
  const protectedText = mask(text)
  if (/(?:前|后|最后|头|剩下|另外)(?:面|边|的)?[\d０-９一二三四五六七八九十两]+(?:处|个标记|项)/u.test(protectedText)) return clarify
  const refs: Reference[] = []
  for (const match of protectedText.matchAll(marker)) {
    const word = match[0], at = match.index!, end = at + word.length
    const previous = refs.at(-1)
    const gap = protectedText.slice(previous?.end ?? 0, at)
    // At a boundary with no punctuation the intervening verb belongs to the
    // preceding marker (“第二处先讨论第一处改写”).
    const prefix = previous && !/[，。！？；,;!?\n]/u.test(gap) ? undefined : gap.match(lead)?.[1]
    const linked = previous && Array.isArray(previous.subject) &&
      (links.test(gap.trim()) || (!gap.trim() && text[at - 1] === '、'))
    const quoted = word.startsWith('◌')
    if (quoted && previous && !trim(gap)) continue
    if (!linked && prefix === undefined) {
      // Support punctuation-free dictation with explicit anchors, but don't
      // interpret "第三人称", chapter numbers or a fragment of a quotation.
      if (!/^第.+[处个句条点项号]$/u.test(word)) continue
      if (word.endsWith('个') && !/^(?:先|再|改|换|写|问|你|我|讨论|为什么|要|不|别)/u.test(text.slice(end))) return clarify
      if (!previous || !gap.trim() || /(?:参照|参考|像|对比|跟|和|到|接|保留)$/u.test(gap.trim())) return clarify
    }
    let subject: Subject
    if (quoted) {
      const excerpt = text.slice(at + 1, end - 1).trim()
      const matches = targets.filter(row => row.text.trim() === excerpt)
      if (matches.length !== 1) return matches.length
        ? '这段原文出现了不止一次，请用编号指定。' : '引号里的内容没有对应的标记，请用编号指定。'
      if (matches[0].skip) return '第 ' + matches[0].number + ' 处未勾选，请核对编号。'
      subject = [matches[0].number]
    } else if (/^其/u.test(word)) {
      subject = 'rest'
    } else if (/^(?:这|所有|全部|都|统一)/u.test(word)) {
      if (previous && !trim(gap)) continue
      const total = word.match(numeral)
      if (total && numberOf(word) !== targets.filter(row => !row.skip).length) return '提到的数量和勾选数不同，请核对编号。'
      subject = 'all'
    } else {
      if (word.startsWith('第') && /^(?:人称|章|节|次|天|年|页|幕|名|遍|步)/u.test(text.slice(end))) continue
      const number = word.startsWith('最后') ? targets.at(-1)?.number ?? 0 : numberOf(word)
      if (!Number.isSafeInteger(number) || number < 1) return '请核对标记编号。'
      const row = targets.find(item => item.number === number)
      if (!row || row.skip) return '第 ' + number + ' 处未勾选或不存在，请核对编号。'
      subject = [number]
    }
    if (linked && Array.isArray(previous.subject) && Array.isArray(subject)) {
      previous.subject.push(...subject)
      previous.end = end
    } else {
      const start = at - (prefix?.length ?? 0)
      refs.push({ at: start, end, subject, prefix: prefix?.trim() ?? '' })
    }
  }
  return refs
}

const discuss = /讨论|聊聊|问问|想问|问一?下|^问|商量|分析|解释|评价|建议|为什么|怎么|如何|哪[里儿]|能不能|要不要|可不可以|会不会|好不好|是不是|是否|[？?]|[吗呢][。！!]?$/u
const hold = /(?:不用|不要|不需要|别|不|无需|不要再|不必|不能|不想|禁止)(?:去|再|先|做|直接|马上|帮我)?(?:改|修改|动|写|删|重写|调整|处理|管|发|换|讨论|润色|修订)|暂缓|跳过|不发|先放着|不动|原样|照旧|按原来|保持不变|放一放|略过|^保留[。！!]?$|保留原(?:句|文)|原句不变/u
const revise = /改成|改为|改写|改得|修改|重写|换成|换个|替换|润色|精简|删掉|删除|缩短|写短|简短|压缩|写长|扩写|重写|精炼|加一句|改一版|去掉|删去|改掉|改短|[改写]得|[写改]一?下|调整|加强|收一点|改自然|改掉|重来|改一改|^改[。！!]?$/u
function intent(note: string, original: SpokenTarget['mode'], classify?: Classify) {
  const plain = mask(note).trim()
  if (/(?:不用|别|不要|不必|不)(?:讨论|分析|解释|问)/u.test(plain)) return 'hold'
  if (discuss.test(plain)) return 'discuss'
  if (hold.test(plain)) return 'hold'
  return revise.test(plain) ? 'edit' : classify?.(plain) ?? original
}

// Offline interpretation only. The output contains stable pin IDs, never ranges,
// so text cannot confer authority to rewrite anything outside the checked marks.
export function interpretNotes(input: string, targets: SpokenTarget[], classify?: Classify): Result {
  const text = input.trim().replaceAll('\r\n', '\n')
  const checked = targets.filter(target => !target.skip)
  if (!checked.length) return fail('请先勾选要处理的选段。')
  if (!text) return fail('请写下想调整或讨论的内容。')
  if (/[「」『』“”"]/u.test(mask(text))) return fail('请先补全引号，再核对意见。')
  const refs = readReferences(text, targets)
  if (typeof refs === 'string') return fail(refs)
  if (!refs.length) {
    if (checked.length !== 1) return fail(clarify)
    refs.push({ at: 0, end: 0, subject: [checked[0].number], prefix: '' })
  }
  if (!filler.test(text.slice(0, refs[0].at))) return fail(clarify)

  const named = new Map<number, string>()
  let shared = '', rest = '', only = false
  for (const [index, ref] of refs.entries()) {
    const { prefix, subject } = ref
    const body = trim(text.slice(ref.end, refs[index + 1]?.at))
    const verb = prefix.match(/(?:为什么|怎么|能不能|讨论(?:一下)?|问(?:一下)?|删掉|删除|润色|别改|不要改|不改|别动|不要动|不动|保留|改写|改)$/u)?.[0]
    const note = verb ? verb + body : body
    if (!note) return fail('还有标记未说明要求，请补充意见。')
    if (prefix.includes('只')) only = true
    if (Array.isArray(subject)) {
      for (const number of subject) {
        if (named.has(number)) return fail('第 ' + number + ' 处出现多次，请合并意见。')
        named.set(number, note)
      }
    } else if (subject === 'all' && !shared) shared = note
    else if (subject === 'rest' && !rest) rest = note
    else return fail('有多条统一要求，请合并成一条。')
  }
  if ((rest && !named.size) || (only && (shared || (rest && !hold.test(mask(rest)))))) return fail(clarify)
  const items: Note[] = []
  for (const target of checked) {
    const { id, number, mode, instruction: existing, automatic } = target
    const direct = named.get(number)
    const prior = existing.trim() && !only ? existing : ''
    const local = direct ?? prior
    const general = direct ? shared : rest || shared
    if (!local && !general) continue
    // A broad request cannot turn an individual question or hold into an edit.
    // Older proposals stored an edit placeholder for unassigned marks.
    // An ambiguous note alone should only start a discussion.
    const fallback = automatic ? 'discuss' : mode
    const localMode = local && (direct || automatic) ? intent(local, fallback, classify) : mode
    const generalMode = general ? intent(general, fallback, classify) : undefined
    if (localMode === 'hold' || generalMode === 'hold') continue
    const next = !local || generalMode === 'discuss' ? generalMode ?? mode : localMode
    if (mode === 'discuss' && !automatic && next === 'edit') {
      return fail('第 ' + number + ' 处仅讨论。如需改写，请先在该处切换用途。')
    }
    const instruction = !local ? general : general && generalMode === next && general !== local
      ? local + '\n' + general : local
    if (instruction.length > 1200) return fail('第 ' + number + ' 处的意见请控制在 1200 字以内。')
    items.push({ id, mode: next, instruction })
  }
  return items.length ? { items } : fail('这些标记都将保留原样，请说明要处理哪一处。')
}
