import { Dialog } from '../../boardui'
import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useLanguage } from '../../i18n'
import { dismissOnBackdrop, InvitationForm, type Invitation } from '../Access/InvitationForm'
import { AuthorAuth } from '../Access/AuthorAuth'
import { moveGlass } from './moveGlass'
import './homeAuth.css'

type Motion = 'opening' | 'ready' | 'closing'

// Only the glass travels. The manuscript stays mounted, and the form never stretches.
export function HomeAuth({ home, enter, entering, close, ref, invitation, draft, english = false }: {
  ref: Ref<() => void>
  english?: boolean
  invitation?: Invitation
  draft?: string
  entering: boolean
  home: RefObject<HTMLDivElement | null>; enter: () => void; close: () => void
}) {
  const { mood } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [motion, setMotion] = useState<Motion>('opening')
  const returning = useRef(false)
  const seed = useRef(1)
  const trip = useRef<ReturnType<typeof moveGlass>>(undefined)
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return
    if (home.current?.querySelector('.fwSheet[open], .fwColumns.isOpen')) return
    event.preventDefault()
    dismiss()
  })
  useImperativeHandle(ref, () => dismiss)

  // A direct /#login visit mounts the parent and child together. Wait for the
  // home's ref and the author's saved margins before measuring either box.
  useEffect(() => {
    const root = home.current!
    const node = dialog.current!
    const panel = card.current!
    const mast = root.querySelector<HTMLElement>('.fwMast')!
    const composer = root.querySelector<HTMLElement>('.fwStart')!
    const footer = root.querySelector<HTMLElement>('.fwFoot')!
    const align = () => {
      node.style.setProperty('--rim', getComputedStyle(root).getPropertyValue('--rim') || '18%')
      node.style.setProperty('--home-gap', getComputedStyle(mast).marginRight)
      node.style.setProperty('--mast-bottom', mast.getBoundingClientRect().bottom + 'px')
    }
    // Keep the real masthead interactive. Only the controls that disappear
    // during the flight must be removed from keyboard navigation.
    composer.inert = footer.inert = true
    root.classList.add('isSigningIn')
    align()
    node.show()
    const size = new ResizeObserver(align)
    size.observe(mast)
    window.addEventListener('resize', align)
    window.addEventListener('keydown', escape, true)
    seed.current = 1 + Math.floor(Math.random() * 2147483646)
    // Measure the actual sign-in method before planning the droplets.
    // If the service is slow, show the waiting card without a long blank frame.
    let timer: number | undefined
    const form = panel.querySelector('[data-preparing]')
    const ready = new MutationObserver(() => {
      if (!form?.hasAttribute('data-preparing')) start()
    })
    function start() {
      ready.disconnect()
      window.clearTimeout(timer)
      if (returning.current) return
      trip.current = moveGlass(root, panel, false, seed.current, () => setMotion('ready'))
    }
    if (form && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      ready.observe(form, { attributes: true, attributeFilter: ['data-preparing'] })
      timer = window.setTimeout(start, 300)
    } else start()
    return () => {
      ready.disconnect()
      window.clearTimeout(timer)
      size.disconnect()
      window.removeEventListener('resize', align)
      window.removeEventListener('keydown', escape, true)
      trip.current?.cancel()
      composer.inert = composer.dataset.state !== 'open'
      footer.inert = false
      root.classList.remove('isSigningIn')
      node.close()
    }
  }, [home])

  useLayoutEffect(() => {
    if (motion !== 'ready') return
    // The ready styles now own the visible card, so release the last frame.
    trip.current?.cancel()
    trip.current = undefined
    const panel = card.current!
    const target = '#loginTitle'
    panel.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
    // Follow registration, errors and the password reset steps without moving the top edge.
    const scroll = panel.querySelector<HTMLElement>('.homeAuthScroll')!
    const glass = panel.querySelector<HTMLElement>('.homeGlass')!
    let height = scroll.offsetHeight
    let resize: Animation | undefined
    const observer = new ResizeObserver(() => {
      const next = scroll.offsetHeight
      if (height === next || returning.current) return
      resize?.cancel()
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        resize = glass.animate([{height: height + 'px'}, {height: next + 'px'}],
          {duration: 240, easing: 'cubic-bezier(.22,.75,.25,1)'})
      }
      height = next
    })
    observer.observe(scroll)
    return () => { observer.disconnect(); resize?.cancel() }
  }, [motion])

  function dismiss() {
    if (returning.current || entering || dialog.current?.querySelector('[aria-busy="true"]')) return
    returning.current = true
    if (motion === 'opening' && !trip.current) return close()
    setMotion('closing')
    if (trip.current?.reverse(close)) return
    trip.current = moveGlass(home.current!, card.current!, true, seed.current, close)
  }
  return createPortal(
    <Dialog ref={dialog} className="homeAuth" data-mood={mood} data-motion={motion} lang={english ? 'en' : 'zh-CN'} aria-labelledby="loginTitle"
      onCancel={event => { event.preventDefault(); dismiss() }}
      onClick={event => dismissOnBackdrop(event, dismiss)}>
      <div ref={card} className="homeAuthCard">
        <div className="homeGlass" aria-hidden="true" />
        <div className="homeAuthScroll" aria-busy={entering} inert={entering || motion !== 'ready'}>
          {invitation ? <InvitationForm {...invitation} draft={draft} close={dismiss} /> :
            <AuthorAuth home english={english} onEnter={enter} onBack={dismiss} />}
        </div>
      </div>
    </Dialog>, document.getElementById('root')!)
}
