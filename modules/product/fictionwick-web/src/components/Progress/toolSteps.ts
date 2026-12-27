import type { Job, Trace } from '../../types/jobs'
import type { useLanguage } from '../../i18n'

type Translate = ReturnType<typeof useLanguage>['t']
type State = 'running' | 'completed' | 'paused' | 'waiting' | 'failed' | 'cancelled' | 'unconfirmed'
export type ToolStep = { seq: number; role: string; action: string; state: State }

// The event stream is an execution record. Only known, author-facing labels
// belong in the transcript, never event summaries, arguments or internal IDs.
function describe(event: Trace, scope: Job['scope'], t: Translate): [string, string] {
  const { stage, role, chapter_number: n } = event.data
  const chapter = n && Number.isSafeInteger(n) && n > 0 ? t('第 ' + n + ' 章', 'chapter ' + n) : ''
  if (stage === 'lookup_evidence') return [t('本机核验', 'Local check'), t('核对获准查阅的原句', 'Check the authorized passage')]
  switch (role || event.node) {
    case 'director': {
      const action = scope === 'discuss' ? t('梳理你的想法，准备回复', 'Review your ideas and prepare a reply')
        : scope === 'analysis' ? t('结合反馈复盘这版故事', 'Review feedback on this draft')
        : t('核对创作要求，安排下一步', 'Check the brief and decide what comes next')
      return [t('总监', 'Director'), action]
    }
    case 'planner': return [t('策划', 'Planner'), scope === 'fill'
      ? t('梳理前后章的衔接', 'Connect the surrounding chapters')
      : t('安排情节与章节走向', 'Map out the plot and chapters')]
    case 'writer': {
      const target = chapter || t('本章', 'the chapter')
      return [t('写作', 'Writer'), stage === 'verify'
        ? t('复核' + target + '与上下文的衔接', 'Check ' + target + ' against the surrounding text')
        : stage === 'revise_once' ? t('从初稿修订' + target, 'Revise ' + target + ' from the first draft')
        : stage === 'correct' ? t('修正' + target + '的冲突', 'Correct inconsistencies in ' + target)
        : t('按构思起草' + target, 'Draft ' + target + ' from the outline')]
    }
    case 'reader': return [t('读者', 'Reader'), stage === 'reread'
      ? t('复读' + (chapter || '改稿') + '，记录感受', 'Reread ' + (chapter || 'the revision') + ' and note reactions')
      : t('独立试读' + chapter + '，记录感受', 'Read ' + (chapter || 'independently') + ' and note reactions')]
    case 'critic': return [t('审稿', 'Reviewer'), t('结合试读反馈检查稿件', 'Review the draft alongside reader feedback')]
    case 'editor': return [t('编辑', 'Editor'), chapter
      ? t('修订' + chapter + '，检查对后文的影响', 'Revise ' + chapter + ' and check what follows')
      : t('修订选段，检查对后文的影响', 'Revise the passage and check what follows')]
    case 'research': return [t('研究', 'Research'), t('提炼写法和适用条件', 'Identify techniques and when to use them')]
    case 'data': return [t('资料整理', 'Analysis'), t('梳理资料中的写法和依据', 'Identify techniques and supporting evidence')]
    case 'verifier': return [t('独立复核', 'Verifier'), t('核对结论是否有依据', 'Check the evidence for each claim')]
    case 'skill': return [t('创作技能', 'Writing skill'), t('按选定的写法处理', 'Apply the selected writing technique')]
    default: return [t('工具', 'Tool'), t('处理本次请求', 'Process this request')]
  }
}

// useJob merges pages in sequence order. A single graph step can contain
// several model calls and an unnumbered local evidence check between them.
export function toolSteps(events: Trace[], job: Pick<Job, 'id' | 'scope' | 'status'>, t: Translate) {
  const rows: ToolStep[] = []
  const pending = new Map<string, ToolStep>()
  const seen = new Set<string>()
  for (const event of events) {
    if (event.run_id !== job.id) continue
    if (event.type === 'pause' || event.type === 'final') {
      // A resumed task has the same run ID. An interrupted attempt cannot
      // become active again or receive credit for the next attempt.
      for (const row of pending.values()) {
        row.state = event.type === 'pause' ? 'paused'
          : job.status === 'running' || job.status === 'ready' || job.status === 'completed' ? 'unconfirmed' : job.status
      }
      pending.clear()
      continue
    }
    const { call_id, stage } = event.data
    const key = call_id ? 'call:' + call_id : `local:${event.step}:${event.node}`
    if (event.type === 'tool_call') {
      if (call_id && seen.has(call_id)) continue
      if (call_id) seen.add(call_id)
      const unresolved = pending.get(key)
      if (unresolved) unresolved.state = 'unconfirmed'
      const [role, action] = describe(event, job.scope, t)
      const row: ToolStep = { seq: event.seq, role, action, state: 'running' }
      rows.push(row)
      pending.set(key, row)
    } else if (event.type === 'tool_result') {
      const row = pending.get(key)
      if (!row) continue
      // Older workers used one fixed string instead of a failure code.
      const failed = stage === 'failed' || event.summary === '受控调用已停止。' ||
        (!call_id && event.node === 'research' && stage !== 'checked')
      row.state = failed ? 'failed' : 'completed'
      pending.delete(key)
    }
  }
  for (const row of pending.values()) {
    row.state = job.status === 'ready' || job.status === 'completed' ? 'unconfirmed' : job.status
  }
  return rows
}
