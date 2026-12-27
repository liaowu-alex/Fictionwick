import { Button } from '../../boardui'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

// The top layer escapes both the scrolling list and the blurred sidebar.
// Keep the menu in the DOM next to its trigger for tab order and theme inheritance.
function positionMenu(button: HTMLButtonElement, box: HTMLDivElement) {
  const bar = button.closest('nav')!.getBoundingClientRect()
  const book = button.closest('.railBook')?.getBoundingClientRect()
  const trigger = button.getBoundingClientRect()
  const anchor = book ?? trigger
  const edge = 10
  const gap = 6
  const space = innerWidth - bar.right - gap - edge
  if (book && space >= 192) {
    box.dataset.align = 'right'
    box.style.width = Math.min(210, space) + 'px'
    box.style.left = bar.right + gap + 'px'
    box.style.maxHeight = innerHeight - edge * 2 + 'px'
    const top = Math.max(edge, Math.min(book.top, innerHeight - edge - box.offsetHeight))
    box.style.top = top + 'px'
    box.style.setProperty('--trigger-y', trigger.top + trigger.height / 2 - top + 'px')
    return
  }

  // In a narrow drawer reserve the entire active row, including its title.
  const above = anchor.top - gap - edge
  const below = innerHeight - anchor.bottom - gap - edge
  box.style.width = Math.min(book ? 210 : 252, bar.width - 24, innerWidth - edge * 2) + 'px'
  const left = book ? Math.min(trigger.left, innerWidth - edge - box.offsetWidth) : bar.left + 12
  box.style.left = left + 'px'
  box.style.setProperty('--trigger-x', trigger.left + trigger.width / 2 - left + 'px')
  const up = below < box.scrollHeight && above > below
  box.dataset.align = up ? 'above' : 'below'
  box.style.maxHeight = (up ? above : below) + 'px'
  box.style[up ? 'bottom' : 'top'] = (up ? innerHeight - anchor.top : anchor.bottom) + gap + 'px'
}

export function RailMenu({ label, className, trigger, children, disabled }: {
  label: string; className: string; trigger: ReactNode; disabled?: boolean
  children: (close: () => void) => ReactNode
}) {
  const id = useId()
  const control = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  useLayoutEffect(() => {
    if (!open) return
    const button = control.current!
    const box = panel.current!
    box.showPopover()
    positionMenu(button, box)

    const outside = (event: Event) => {
      const target = event.target as Node
      if (!box.contains(target) && !button.contains(target)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
      button.focus({ preventScroll: true })
    }
    const list = button.closest('.railScroll')
    list?.addEventListener('scroll', close)
    window.addEventListener('resize', close)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape, true)
    return () => {
      list?.removeEventListener('scroll', close)
      window.removeEventListener('resize', close)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open])

  return <>
    <Button ref={control} className={className} title={label} aria-label={label} disabled={disabled}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}
      onKeyDown={event => {
        if (event.key !== 'ArrowDown') return
        event.preventDefault()
        setOpen(true)
        requestAnimationFrame(() => panel.current?.querySelector('button')?.focus())
      }}>{trigger}</Button>
    {open && <div id={id} ref={panel} popover="manual" className="railPopover scroll" role="group" aria-label={label}>
      {children(() => {
        close()
        control.current?.focus({ preventScroll: true })
      })}
    </div>}
  </>
}
