// A small offline intent model for the demo. It receives only one unquoted
// instruction at a time, never story ranges. Uncertain predictions abstain.
type Intent = 'discuss' | 'edit'
const examples: Record<Intent, string[]> = {
  edit: [
    '把这句话写得更轻一点', '让口气再自然些', '再简洁一点', '语气再柔和一些', '改得口语化一些',
    '节奏放慢一点', '写得更克制些', '语气再冷一点', '把语气放软些', '帮我润色一下', '帮我换一种说法',
    '用短句写', '直接压缩成两句话', '多给一点细节', '这里少说两句', '给我换个词', '把这句说得更直白',
    '把这一段收紧些', '给人物加点动作', '用动作表现出来', '换一个更生活化的表达', '改成第一人称',
    '把对白写得俏皮些', '写得含蓄一些', '节奏加快一点', '环境描写再丰富些', '再生动一点', '多一点留白',
  ],
  discuss: [
    '读起来有点怪', '听上去不太对劲', '这段感觉很生硬', '这样合理不合理', '你怎么看', '逻辑通不通',
    '我没读懂这句话', '哪里出了问题', '帮我看看问题在哪', '我读着不太顺', '想听听你的意见',
    '人物的动机是什么', '我有点不理解', '为什么放在这里', '给我讲讲这样写的用意', '说说你的理解',
    '先聊一下人物的感受', '谈谈这个设定', '读者看得懂不懂', '担心节奏有问题', '感觉有些啰嗦',
    '这里会不会太刻意', '你觉得这句有问题没有', '这两句是不是有矛盾', '这个词合适不合适', '这是伏笔吗',
  ],
}

function features(text: string) {
  const chars = Array.from(text.replace(/[\s\p{P}◌]/gu, ''))
  return new Set(chars.slice(1).map((b, i) => chars[i] + b))
}

// Binary multinomial Naive Bayes with additive smoothing and a rejection band.
function train(lines: string[]) {
  const counts = new Map<string, number>()
  let total = 0
  for (const line of lines) for (const pair of features(line)) {
    counts.set(pair, (counts.get(pair) ?? 0) + 1)
    total++
  }
  return { counts, total }
}
const edit = train(examples.edit)
const discuss = train(examples.discuss)
const vocabulary = new Set([...edit.counts.keys(), ...discuss.counts.keys()]).size
export function classifyIntent(text: string): Intent | undefined {
  let score = 0
  let matched = 0
  for (const pair of features(text)) {
    const a = edit.counts.get(pair) ?? 0
    const b = discuss.counts.get(pair) ?? 0
    if (!a && !b) continue
    matched++
    score += Math.log((a + 1) / (edit.total + vocabulary)) - Math.log((b + 1) / (discuss.total + vocabulary))
  }
  if (matched < 2 || Math.abs(score) < 1.65) return
  if (score < 0) return 'discuss'
  if (!/[否不别未勿没么何吗怎？?]/u.test(text)) return 'edit'
}
