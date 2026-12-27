import type { TrialGroup } from '../../stores/entrance'
import { interpretNotes } from './spokenNotes'
import { classifyIntent } from './intentClassifier'

type Item = TrialGroup['items'][number]

type Mark = { id: string; automatic?: boolean; mode?: 'edit' | 'discuss' }
export type PassagePlan = {
  fields: Record<string, { skip?: boolean }>
  shared?: { text: string }
  sharedError?: string
  items: Item[]
}

// The queue, pins and ink must agree even before an automatic mark has a note.
export function passageState(row: Mark, group?: PassagePlan) {
  const planned = group?.items.find(item => item.id === row.id)
  const mode = planned?.mode ?? (row.automatic ? 'auto' : row.mode ?? 'edit')
  const skip = !!group?.fields[row.id]?.skip
  const omit = !skip && !!group?.shared?.text.trim() && !planned && !group.sharedError
  return { mode, skip, omit, planned }
}

// A marked phrase has the same author intent in a draft and in a proposal.
export function planPassages(validRows: (Item & { automatic?: boolean })[],
  fields: Record<string, { skip?: boolean }>, shared?: { text: string; ids: string[] }): { items: Item[]; error?: string } {
  const ordinal = (id: string) => validRows.findIndex(row => row.id === id) + 1
  const checked = validRows.filter(row => !fields[row.id]?.skip)
  const spoken = shared?.text.trim() ?? ''
  if (!spoken) {
    const items: Item[] = []
    for (const row of checked) {
      if (!row.automatic) {
        items.push(row)
        continue
      }
      if (!row.instruction.trim()) continue
      const number = ordinal(row.id)
      const parsed = interpretNotes(row.instruction, [{ ...row, number, skip: false }], classifyIntent)
      if (parsed.error) return { items: [], error: '第 ' + number + ' 处，' + parsed.error }
      const item = parsed.items[0]
      if (item) items.push({ ...row, ...item, context: undefined })
    }
    return { items }
  }
  if (shared?.ids.some((id, index) => validRows[index]?.id !== id)) {
    return { items: [], error: '标记顺序有变化，请核对并编辑下面的意见。' }
  }
  const parsed = interpretNotes(spoken, validRows.map((row, i) =>
    ({ ...row, number: i + 1, skip: !!fields[row.id]?.skip })), classifyIntent)
  if (parsed.error) return { items: [], error: parsed.error }
  const items: Item[] = []
  for (const item of parsed.items) {
    const row = checked.find(r => r.id === item.id)
    if (!row || !item.instruction.trim() || item.instruction.length > 1200) {
      return { items: [], error: '请核对标记和每处的要求。' }
    }
    if (!row.automatic && row.mode === 'discuss' && item.mode === 'edit') {
      return { items: [], error: '第 ' + ordinal(item.id) + ' 处仅讨论。如需改写，请先在该处切换用途。' }
    }
    items.push({ ...row, ...item, context: row.mode === item.mode && item.mode === 'edit' ? row.context : undefined })
  }
  return { items }
}
