import { useLanguage } from '../../i18n'

// Keep the original prompt text and the IDs used to locate it independent of
// the display language. The shortcuts change labels, never an author's draft.
export const prompts = ['更自然', '更克制', '加强情绪', '换一种写法']
export const questions = ['哪里读起来不自然？', '人物的反应合理吗？', '怎么写更有画面感？']
const labels: Record<string, string> = {
  更自然: 'Make it flow', 更克制: 'More subtle', 加强情绪: 'More emotion', 换一种写法: 'Try another way',
  '哪里读起来不自然？': 'What sounds awkward?',
  '人物的反应合理吗？': 'Is the reaction believable?',
  '怎么写更有画面感？': 'How can I make it more vivid?',
  补到句首: 'To sentence start', 补到句尾: 'To sentence end', 前一句: 'Previous sentence', 后一句: 'Next sentence',
}

export function usePassageCopy() {
  const { t } = useLanguage()
  return {
    isPrompt: (text: string, line: string) => text === line || text === labels[line],
    appendPrompt(text: string, line: string) {
      const choice = t(line, labels[line] ?? line)
      const preset = [...prompts, ...questions].some(item => text === item || text === labels[item])
      return text.trim() && !preset ? text.trim() + t('，', ', ') + choice : choice
    },
    label: (line: string) => t(line, labels[line] ?? line),
    contextLabel(left: boolean, right: boolean) {
      if (left && right) return t('参考上下两句，只改高亮处', 'Read both neighboring sentences. Edit only the highlight.')
      return left ? t('参考上一句，只改高亮处', 'Read the previous sentence. Edit only the highlight.')
        : t('参考下一句，只改高亮处', 'Read the next sentence. Edit only the highlight.')
    },
    contextNote: (consent: boolean) => consent
      ? t('标为参考的邻句不会被改动。', 'Sentences used as context stay unchanged.')
      : t('同段上下文只供参考。邻段需另选授权。', 'The rest of the paragraph is read-only. Other paragraphs need separate permission.'),
  }
}

// Only local validator messages go through this function, never notes or prose.
const messages: Record<string, string> = {
  '请按选段编号逐行填写，如「1. 语气更自然」。': 'Use one line per selection, for example “1. Make it flow”.',
  '这条意见对应哪一处？可以说「第二处改得自然一点」或「这几处都改」。': 'Which selection do you mean? Use the selection numbers or edit the notes individually.',
  '这段原文出现了不止一次，请用编号指定。': 'This passage occurs more than once. Use its number.',
  '引号里的内容没有对应的标记，请用编号指定。': 'No selection matches that quote. Use its number.',
  '提到的数量和勾选数不同，请核对编号。': 'The count differs from the checked selections. Check the numbers.',
  '请核对标记编号。': 'Check the selection numbers.',
  '请先勾选要处理的选段。': 'Choose the selections to include.',
  '请写下想调整或讨论的内容。': 'Describe what you want to edit or discuss.',
  '请先补全引号，再核对意见。': 'Close the quotation marks and review your notes.',
  '还有标记未说明要求，请补充意见。': 'Add instructions for the remaining selections.',
  '有多条统一要求，请合并成一条。': 'Combine the shared instructions into one request.',
  '这些标记都将保留原样，请说明要处理哪一处。': 'All selections would stay unchanged. Which one should we work on?',
  '标记顺序有变化，请核对并编辑下面的意见。': 'The order has changed. Review and edit your notes.',
  '请核对标记和每处的要求。': 'Check the selections and their instructions.',
  '本章还没保存，意见仍在，请核对后重试。': 'Chapter not saved. Your notes are still here. Review them and try again.',
  '未能完成全部请求。已返回的建议会保留，请核对任务记录。': 'Some requests failed. Returned suggestions are saved. Check task history.',
  '保存后的选段与原稿不符，未发送。请重新核对。': 'The saved selection differs from the original. Review it before sending.',
}

export function passageWarning(message: string): string {
  const match = /^第 (\d+) (.+)$/u.exec(message)
  if (!match) return messages[message] ?? message
  const [, number, issue] = match
  if (issue.startsWith('处，')) return 'Selection ' + number + ' · ' + passageWarning(issue.slice(2))
  if (issue === '行请用「1. 意见」这样的格式，续行缩进两格。') {
    return 'Line ' + number + ' · Use “1. Feedback” and indent continuation lines by two spaces.'
  }
  const prefix = 'Selection ' + number
  switch (issue) {
    case '处未勾选或不存在，请核对编号。': return prefix + ' is unchecked or missing. Check the number.'
    case '处未勾选，请核对编号。': return prefix + ' is unchecked. Check the number.'
    case '处重复了，请合并意见。':
    case '处出现多次，请合并意见。': return prefix + ' appears twice. Combine its notes.'
    case '处的意见请控制在 1200 字以内。': return prefix + ' · Keep the note within 1,200 characters.'
    case '处仅讨论。如需改写，请先在该处切换用途。': return prefix + ' is for discussion only. Switch to Edit to request a rewrite.'
    default: return message
  }
}
