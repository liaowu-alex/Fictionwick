import type { Preferences } from '../pages/Profile/preferences'
import type { CustomSkill } from '../pages/Skills/skillCatalog'

// Only use clear manuscript targets. Do not infer a book length from arbitrary
// numbers, references or chapter sizes inside a brief.
export function storyGoal(text: string, fallback: number): number | undefined {
  if (!fallback) return
  const match = text.match(/(?:^\s*(?:请)?(?:帮我)?写|^|目标(?:字数)?|全(?:文|篇)|共计?|写一[篇部本]|篇幅|长度|total(?: of)?|target(?: length)?)\s*[为约是：:]?\s*(\d{1,7}(?:,\d{3}){0,2}(?:\.\d+)?|[一二两三四五六七八九十])\s*([千万]?)\s*(?:字|characters?\b|chars?\b)/iu)
  if (!match || !match[2] && !/^\d/.test(match[1])) return fallback
  const numeral = match[1] === '两' ? '二' : match[1]
  const value = Number(numeral.replaceAll(',', '')) || '零一二三四五六七八九十'.indexOf(numeral)
  const goal = value * (match[2] === '万' ? 10000 : match[2] === '千' ? 1000 : 1)
  return Number.isSafeInteger(goal) && goal > 0 && goal <= 1_000_000 ? goal : fallback
}

export function preferenceSkills(prefs: Preferences, english: boolean, personal?: CustomSkill) {
  const skills: CustomSkill[] = []
  const styles = {
    auto: '',
    brief: english ? 'Be concise and lead with the conclusion.' : '总监回复简明直接，先给结论。',
    guide: english ? 'Ask questions to help me develop my ideas.' : '总监用问题引导我补全想法。',
    analysis: english ? 'Analyze the writing choices and explain the trade-offs.' : '总监详细分析写法，说明理由与取舍。',
  }
  const language = { auto: '', zh: english ? 'Write the story in Chinese.' : '故事正文用中文创作。',
    en: english ? 'Write the story in English.' : '故事正文用英文创作。' }
  const prompt = [language[prefs.writingLanguage], styles[prefs.directorStyle], prefs.writingInstructions.trim()]
    .filter(Boolean).join('\n')
  if (prompt) skills.push({ id: 'writing-preferences', name: english ? 'Writing preferences' : '创作偏好',
    category: '写作', prompt })
  if (personal && personal.id === prefs.defaultSkill) skills.push(personal)
  return skills
}
