import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useId, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  RiAddLine, RiArrowRightUpLine, RiBookShelfLine, RiLightbulbLine, RiPushpinFill, RiSideBarLine, RiSparkling2Line,
} from '@remixicon/react'
import type { Book } from '../../types/workspace'
import { DeliveryDot } from './DeliveryDot'
import signature from '../../assets/signature.svg'
import { activeAccess, scoped, soloPrefix } from '../../stores/access'
import './storyRail.css'

export function RailGroup({ name, title, count = 1, unread = false, children }: {
  name: 'trial' | 'sample' | 'recent'; title: string; count?: number; unread?: boolean; children: ReactNode
}) {
  const { t } = useLanguage()
  const id = useId()
  const owner = scoped ? activeAccess()?.layoutId : soloPrefix
  const key = owner && 'fictionwick.rail.group.' + owner + '.' + name
  const [folded, fold] = useState(() => {
    try { return !!key && localStorage.getItem(key) === 'closed' }
    catch { return false }
  })
  function toggle() {
    fold(!folded)
    if (!key) return
    try {
      if (folded) localStorage.removeItem(key)
      else localStorage.setItem(key, 'closed')
    } catch { /* Folding still works if local preferences are unavailable. */ }
  }
  const countLabel = t(title + '，' + count + ' 部作品', `${title}, ${count} ${count === 1 ? 'story' : 'stories'}`)
  return <div className="railLibrary">
    <h3><Button className="railGroupToggle" data-group={name} data-unread={folded && unread || undefined} aria-controls={id}
      aria-label={folded ? countLabel + (unread ? t('，有新回复', ', new results') : '') : title}
      aria-expanded={!folded} onClick={toggle}>
      {title}
      {folded && <span data-count={count} aria-hidden />}
      <Chevron />
    </Button></h3>
    <div id={id} className="railGroupPanel" inert={folded}>
      <div>{children}</div>
    </div>
  </div>
}

export function RailStart({ collapse, start, shelf, onShelf, busy, dismiss }: {
  collapse: () => void; start: () => void; shelf?: () => void; onShelf?: boolean
  busy: boolean; dismiss: () => void
}) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const location = useLocation()
  const skills = !onShelf && location.hash === '#skills'
  const ideasOpen = onShelf && params.get('part') === 'ideas'
  function openSkills() {
    dismiss()
    if (skills) return
    const next = new URLSearchParams()
    const project = params.get('project_id')
    if (project) next.set('project_id', project)
    navigate({ search: next.toString(), hash: '#skills' })
  }
  return <>
    <div className="brand">
      <Button aria-label={t('Fictionwick 首页', 'Fictionwick home')} title={t('返回首页', 'Back to home')} onClick={() => navigate('/')}>
        <img className="fwBrand" src={signature} alt="Fictionwick" />
      </Button>
      <Button className="icon" aria-label={t('收起项目栏', 'Collapse sidebar')} title={t('收起项目栏', 'Collapse sidebar')} aria-controls="studio-rail"
        aria-expanded="true" onClick={collapse}><RiSideBarLine /></Button>
    </div>
    <div className="railLinks">
      <Button className="newProject" disabled={busy} onClick={start}><RiAddLine />{t('写新故事', 'New story')}</Button>
      {shelf && <Button className="railShelf" title={t('我的作品 · 资产库', 'My stories · Library')} onClick={shelf} aria-current={onShelf && !ideasOpen ? 'page' : undefined}><RiBookShelfLine />{t('我的作品', 'My stories')}</Button>}
      <Button className="ideaToggle" aria-current={ideasOpen ? 'page' : undefined}
        disabled={busy} onClick={() => {
          dismiss()
          if (ideasOpen) return
          const next = new URLSearchParams()
          const project = params.get('project_id')
          if (project) next.set('project_id', project)
          next.set('view', 'shelf')
          next.set('part', 'ideas')
          navigate({ search: next.toString(), hash: '' })
        }}><RiLightbulbLine />{t('灵感收藏', 'Saved ideas')}</Button>
      <Button className="openSkills" aria-current={skills ? "page" : undefined} onClick={openSkills}><RiSparkling2Line />{t('创作技能', 'Writing skills')}</Button>
    </div>
  </>
}

// Assign a preset from the stable work ID. Neither titles nor text go to an image service.
export function coverIndex(id: string) {
  let n = 0
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0
  return n % 8
}

export function RailBook({ book, title, detail, current, cover, pinned, visit, children }: {
  book?: Book; title: string; detail: string; current?: boolean; cover: number; pinned?: boolean
  visit: () => void; children?: ReactNode
}) {
  const { t } = useLanguage()
  return <div data-story-id={book?.id} className={'railBook' + (current ? ' isCurrent' : '')}>
    <Button className="projectRow" aria-current={current ? 'page' : undefined} onClick={visit} title={title}>
      <span className="railCover" data-cover={cover} aria-hidden="true" />
      <span className="projectLabel">
        <span className="railTitle">{pinned && <RiPushpinFill aria-label={t('已置顶', 'Pinned')} />}<span className="cut">{title}</span></span>
        <small className="cut" title={detail}>{detail}</small>
        {book && <DeliveryDot book={book} />}
      </span>
    </Button>
    {children}
  </div>
}

export function MoreBooks({ shelf }: { shelf: () => void }) {
  const { t } = useLanguage()
  return <Button className="railAll" onClick={shelf}>{t('查看全部作品', 'View all stories')}<RiArrowRightUpLine /></Button>
}
