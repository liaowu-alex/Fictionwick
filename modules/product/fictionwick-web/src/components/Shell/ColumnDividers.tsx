import { getPreferences } from '../../pages/Profile/preferences'
import { notes } from '../../utils/requests'
import { useLanguage } from '../../i18n'
import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type PointerEvent,
} from 'react'
import { activeAccess, scoped, soloPrefix } from '../../stores/access'
import './columns.css'

export const ColumnHost = createContext<HTMLElement | null>(null)

type Mode = 'book' | 'sheet' | 'review'
type Drag = { id: number; start: number; initial: number; handle: HTMLDivElement }
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))

function preferenceKey() {
  if (!scoped) return soloPrefix + '.layout.v1'
  const id = activeAccess()?.layoutId
  return id ? 'fictionwick.scoped.layout.v1.' + id : undefined
}

export function resetColumns() {
  const key = preferenceKey()
  try {
    if (key) localStorage.removeItem(key)
    if (scoped) notes().set('railCollapsed', '')
    else sessionStorage.removeItem(soloPrefix + '.studio.collapsed')
    window.dispatchEvent(new Event('fictionwick:layout-reset'))
    return true
  } catch {
    window.dispatchEvent(new Event('fictionwick:preference-error'))
    return false
  }
}

// Older preferences used two fractions of the entire window. Keep only the
// relative split between chat and text, never a user-defined rail width.
function readShare(key?: string): number | undefined {
  if (!key) return
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null')
    if (!value) return
    const share = value.share ?? (Number.isFinite(value.chat) && Number.isFinite(value.rail) &&
      value.rail > 0 && value.rail < 1 ? value.chat / (1 - value.rail) : undefined)
    if (Number.isFinite(share) && share > 0 && share < 1) return share
  } catch { /* Invalid or unavailable local preferences use the default layout. */ }
}

export function ColumnDividers({ mode, folded }: { mode: Mode; folded: boolean }) {
  const { t } = useLanguage()
  const main = useContext(ColumnHost)
  const subscribe = useCallback((resize: () => void) => {
    if (!main) return () => {}
    const observer = new ResizeObserver(resize)
    observer.observe(main)
    return () => observer.disconnect()
  }, [main])
  const space = useSyncExternalStore(subscribe, () => main?.clientWidth ?? window.innerWidth)
  const [key] = useState(preferenceKey)
  const [saved, setSaved] = useState(() => getPreferences().rememberLayout ? readShare(key) : undefined)
  useEffect(() => {
    const reset = () => setSaved(undefined)
    window.addEventListener('fictionwick:layout-reset', reset)
    return () => window.removeEventListener('fictionwick:layout-reset', reset)
  }, [])
  const [preview, setPreview] = useState<number>()
  const drag = useRef<Drag | null>(null)
  const min = mode === 'sheet' ? 380 : 308
  const max = Math.max(min, space - (mode === 'sheet' ? 344 : 392))
  const defaultChat = mode === 'sheet' ? space * .56 : mode === 'book' ? clamp(space * .375, 316, 520)
    : clamp(space * .375, 312, 352)
  const value = clamp(preview ?? (saved ? saved * space : defaultChat), min, max)

  useLayoutEffect(() => {
    if (!main) return
    main.style.setProperty('--conversation-size', value + 'px')
    return () => { main.style.removeProperty('--conversation-size') }
  }, [main, value])

  function persist(next?: number) {
    const share = next === undefined ? undefined : next / space
    setSaved(share)
    if (!getPreferences().rememberLayout || !key || key !== preferenceKey()) return
    try {
      if (share) localStorage.setItem(key, JSON.stringify({ share }))
      else localStorage.removeItem(key)
    } catch { /* Still allow resizing for this view when storage is blocked. */ }
  }

  function cancel() {
    const current = drag.current
    drag.current = null
    if (current?.handle.hasPointerCapture(current.id)) current.handle.releasePointerCapture(current.id)
    setPreview(undefined)
  }
  useEffect(() => {
    if (drag.current) cancel()
    window.addEventListener('blur', cancel)
    return () => window.removeEventListener('blur', cancel)
  }, [space, folded, mode])

  function pointer(event: PointerEvent<HTMLDivElement>, finish: boolean) {
    const grip = drag.current
    if (!grip || grip.id !== event.pointerId) return
    const next = clamp(grip.initial + event.clientX - grip.start, min, max)
    if (!finish) return setPreview(next)
    if (Math.abs(next - grip.initial) > .1) persist(next)
    cancel()
  }

  if (folded) return null
  const width = Math.round(value)
  const percent = Math.round(value / space * 100)
  return <div role="separator" tabIndex={0} aria-orientation="vertical"
    aria-label={t('调整对话栏宽度', 'Resize chat panel')} aria-controls="studio-conversation"
    aria-valuemin={Math.round(min)} aria-valuemax={Math.round(max)} aria-valuenow={width}
    aria-valuetext={t(`${width} 像素，约占写作区 ${percent}%`, `${width} pixels, about ${percent}% of the writing area`)}
    title={t('调整对话与阅读宽度，双击恢复默认比例', 'Resize chat and reading panels. Double-click to reset.')} data-edge="chat"
    className={'columnDivider' + (preview !== undefined ? ' resizing' : '')}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0 || drag.current) return
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.focus({ preventScroll: true })
      drag.current = { id: event.pointerId, start: event.clientX, initial: value, handle: event.currentTarget }
      setPreview(value)
    }}
    onPointerMove={event => pointer(event, false)} onPointerUp={event => pointer(event, true)}
    onLostPointerCapture={event => { if (drag.current?.id === event.pointerId) cancel() }}
    onPointerCancel={cancel} onDoubleClick={() => persist()}
    onKeyDown={event => {
      if (event.key === 'Escape') { cancel(); return }
      if (drag.current || event.metaKey || event.ctrlKey || event.altKey) return
      const step = event.shiftKey ? 1 : 10
      const delta = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step :
        event.key === 'Home' ? min - value : event.key === 'End' ? max - value : undefined
      if (delta === undefined && event.key !== 'Enter') return
      event.preventDefault()
      if (delta === undefined) persist()
      else if (clamp(value + delta, min, max) !== value) persist(clamp(value + delta, min, max))
    }} />
}
