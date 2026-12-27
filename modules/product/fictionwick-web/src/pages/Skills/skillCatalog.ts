import { scoped } from '../../stores/access'
import { notes } from '../../utils/requests'
import { signedAuthor } from '../Access/authorSession'
import { categories, englishCategories, englishSkills, skills } from './skills'

export type CustomSkill = { id: string; name: string; category: string; prompt: string }
export const stages = categories.slice(1, 4)
const skillOwner = () => scoped ? 'session' : signedAuthor() || 'visitor'
export const storageKey = () => 'custom-skills.v1.' + skillOwner()
export const favoriteKey = () => 'skill-picks.' + skillOwner()

export function readSkills(): CustomSkill[] | undefined {
  try {
    const rows = JSON.parse(notes().get(storageKey()) || '[]')
    if (Array.isArray(rows) && rows.every(item => typeof item?.id === 'string' &&
      item.id.startsWith('custom.') && typeof item.name === 'string' &&
      typeof item.prompt === 'string' && stages.includes(item.category))) return rows
  } catch { /* Preserve the original data when storage is unavailable. */ }
}

export function readFavorites() {
  try {
    const parsed: unknown = JSON.parse(notes().get(favoriteKey()) || '[]')
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch { return [] }
}

// Built-in ids stay the same when the author switches languages.
export function catalog(custom: CustomSkill[] | undefined, english: boolean): CustomSkill[] {
  return [...(custom ?? []), ...skills.map(({ name: id, prompt, category }) => {
    const copy = english && englishSkills[id]
    return { id, category, name: copy ? copy[0] : id, prompt: copy ? copy[1] : prompt }
  })]
}

export function matchesSkill(skill: CustomSkill, query: string) {
  const term = query.trim().toLowerCase()
  if (!term) return true
  const builtin = skills.find(item => item.name === skill.id)
  return [skill.name, skill.prompt, skill.category, englishCategories[skill.category], builtin?.name,
    builtin?.prompt, ...(englishSkills[skill.id] ?? [])].join(' ').toLowerCase().includes(term)
}
