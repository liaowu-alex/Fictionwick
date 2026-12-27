import type { LocalDraft } from '../stores/drafts'
import type { WorkspaceActions } from '../stores/workspace'
import type { Chapter } from '../types/workspace'

export function editedChapters(chapters: Chapter[], edits: LocalDraft[]) {
  if (!edits.length) return chapters
  const byId = new Map(edits.map(({ chapter }) => [chapter.id, chapter]))
  return chapters.map(chapter => byId.get(chapter.id) ?? chapter)
}

export function stageChapter(edits: LocalDraft[], copy: LocalDraft) {
  const index = edits.findIndex(d => d.chapter.id === copy.chapter.id)
  return index < 0 ? [...edits, copy] : edits.with(index, copy)
}

interface Editor {
  active: boolean
  base: string
  edits: LocalDraft[]
  save: WorkspaceActions['save']
  discard: (copy: LocalDraft, committed: boolean) => Promise<void>
}

// Re-read the committed workspace before each request. A save captures the
// version number of its render, and concurrent changes must stop the queue.
export async function saveChapters(edits: LocalDraft[], base: string, current: () => Editor | undefined,
  advance: (revision: string) => void, onSaved?: (revisionId: string) => void) {
  if (!edits.length) return false
  const first = edits[0]
  // Sending a passage requires the active chapter to remain mounted until
  // the last acknowledgement. A partial save must never dispatch it.
  const queue = onSaved ? [...edits.slice(1), first] : edits
  let expected = base
  for (const copy of queue) {
    const editor = current()
    if (!editor?.active || editor.base !== expected || !editor.edits.includes(copy)) return false
    const ok = await editor.save({ kind: 'save_chapter', chapter: copy.chapter }, revision => {
      if (revision) {
        expected = revision
        advance(revision)
        if (copy === first) onSaved?.(revision)
      }
      // Pending copies retain their disk baselines for comparison on reload.
      return editor.discard(copy, true)
    })
    if (!ok) return false
  }
  return true
}
