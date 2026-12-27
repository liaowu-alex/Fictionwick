import { useLanguage } from '../../i18n'
import { Button, Dialog } from '../../boardui'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { RiCloseLine } from '@remixicon/react'
import './passage.css'

export function PassageDialog({ title, caption, children, close, busy }: {
  title: string; caption: string; children: ReactNode; close: () => void; busy?: boolean
}) {
  const { t } = useLanguage()
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const modal = ref.current!
    modal.showModal()
    const field = modal.querySelector<HTMLElement>('[data-initial]')
    if (window.matchMedia('(pointer: fine)').matches) field?.focus({ preventScroll: true })
    field?.closest('.pendingEdits li')?.scrollIntoView({ block: 'nearest' })
    return () => modal.close()
  }, [])
  return <Dialog className="passageDialog scroll" ref={ref} aria-label={title}
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <header>
      <h2>{title}</h2>
      <small>{caption}</small>
      <Button type="button" className="icon" aria-label={t('关闭', 'Close')} disabled={busy} onClick={close}><RiCloseLine /></Button>
    </header>
    {children}
  </Dialog>
}
