import { useLanguage } from '../../i18n'
import type { Issue } from '../../types/review'
import type { Memory } from '../../types/workspace'

// These category names also serve as API keys. Translate only the visible label.
type Kind = Memory['kind'] | Issue['kind']
const names: Record<Kind, string> = {
  叙事事实: 'Story fact', 角色知情: 'Character knowledge', 角色误信: 'Character misconception',
  读者已知: 'Reader knowledge', 待收伏笔: 'Open thread', 伏笔兑现: 'Payoff',
  硬冲突: 'Contradiction', 共鸣不足: 'Weak emotional connection', 偏好: 'Preference',
}

export function StoryTerm({ kind }: { kind: Kind }) {
  const { t } = useLanguage()
  return t(kind, names[kind] ?? kind)
}
