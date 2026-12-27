import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useLanguage } from '../../i18n'
import { IdeaLibrary } from '../../components/Inspiration/IdeaLibrary'
import { scoped } from '../../stores/access'
import { enterStudio, studioPath } from '../../stores/entrance'
import { currentTrial, freshTrial, keepTrial } from '../../stores/opening/trial'
import { useWorkspace } from '../../stores/workspace'
import { readReferences, writeReferences } from '../../stores/useInspirationDraft'
import type { Inspiration } from '../../stores/inspirations'
import { notes } from '../../utils/requests'
import { signedAuthor } from '../Access/authorSession'

export function ShelfIdeas({ search, clear, actions }: { search: string; clear: () => void; actions: HTMLDivElement | null }) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { data: { books }, open } = useWorkspace()
  const project = books.find(book => book.id === params.get('project_id'))?.id
  const trial = project ? undefined : currentTrial()
  const [error, warn] = useState('')
  const [attached] = useState(() => {
    try { return trial?.seed ? trial.references ?? [] : readReferences(project) } catch { return [] }
  })
  function attach(items: Inspiration[]) {
    try {
      if (trial?.seed) {
        keepTrial({ ...trial, references: [...(trial.references ?? []), ...items] })
      } else {
        const current = readReferences(project)
        writeReferences(project, [...current, ...items.filter(item => !current.some(entry => entry.id === item.id))])
      }
      open(project)
    } catch { warn(t('未能引用灵感，请检查浏览器存储。', 'Couldn’t add references. Check browser storage.')) }
  }
  // The opening catalogue still supports the separate “add to draft” action.
  function insert(text: string) {
    try {
      if (project) {
        const draft = notes(project)
        const previous = draft.get('draft')
        if (!previous.split('\n').includes(text)) draft.set('draft', previous.trim() ? previous + '\n' + text : text)
        return open(project)
      }
      const trial = currentTrial()
      if (!scoped && (trial?.seed || !signedAuthor())) {
        const draft = trial ?? freshTrial()
        if (draft.passage || draft.opinions?.open) return warn(t('当前草稿正在处理选段，请先回到工作台完成选段。', 'Go back to the studio and finish working on your selection first.'))
        const follow = draft.follow.split('\n').includes(text) ? draft.follow :
          draft.follow.trim() ? draft.follow + '\n' + text : text
        if (follow.length > 1200) return warn(t('加上这句会超过 1200 字，请先缩短草稿。', 'This would exceed the 1,200-character limit. Shorten your draft first.'))
        keepTrial({ ...draft, follow })
        return navigate(studioPath)
      }
      const current = notes().get('draft')
      navigate(enterStudio('studio', current.split('\n').includes(text) ? '' : text))
    } catch { warn(t('未能填入草稿，请检查浏览器存储。', 'Couldn’t add to draft. Check your browser storage.')) }
  }
  return <div className="shelf-openings">
    {error && <p role="alert">{error}</p>}
    <IdeaLibrary actions={actions} search={search} clear={clear} insert={insert} attached={attached} attach={attach} />
  </div>
}
