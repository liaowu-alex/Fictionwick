import { reduceMotion } from '../Profile/preferences'
import { useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { useLocation } from 'react-router'
import { wakeGlass } from './wakeGlass'

type Phase = 'closed' | 'waking' | 'open'
type Point = {x:number; y:number}

export function useStoryStart(home: RefObject<HTMLElement | null>, area: RefObject<HTMLTextAreaElement | null>,
  hasText: boolean, active: boolean) {
  const { hash } = useLocation()
  const [state, change] = useState<Phase>(hasText ? 'open' : 'closed')
  const point = useRef<Point>({x:0, y:0})
  const focus = useRef(false)
  const blocked = !active || ['#login', '#shelf-login', '#profile'].includes(hash)

  function open() {
    focus.current = true
    change('open')
  }
  function wake(event: MouseEvent<HTMLDivElement>) {
    if (state !== 'closed' || blocked) return
    const target = event.target
    // React events from the account portal bubble through the header too.
    if (!(target instanceof Element) || !event.currentTarget.contains(target) ||
        target.closest('a, button:not(.fwBegin), input, textarea, select, dialog, [data-menu]')) return
    if (window.getSelection()?.type === 'Range' && !target.closest('.fwBegin')) return
    if (reduceMotion() || !event.detail || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      open()
      return
    }
    point.current = { x:event.clientX, y:event.clientY }
    change('waking')
  }

  useLayoutEffect(() => {
    if (blocked) {
      focus.current = false
      if (state === 'waking') change('closed')
      return
    }
    if (state === 'waking' && home.current && area.current) {
      const card = area.current.closest<HTMLElement>('.fwStart')!
      return wakeGlass(home.current, card, point.current, open)
    }
    if (state === 'open' && focus.current) {
      focus.current = false
      area.current?.focus({preventScroll:true})
    }
  }, [state, blocked, area, home])

  return { state, wake, open, cue:state === 'closed' && !blocked }
}
