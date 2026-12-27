import { useLanguage } from '../../i18n'
import { Button } from '../../boardui'
import { useEffect, useId, useRef, useState } from 'react'
import { RiFontSize } from '@remixicon/react'
import { notes } from '../../utils/requests'
import './readingSize.css'

const sizes = ['auto', '16', '18', '22'] as const
type Size = typeof sizes[number]

export function useReadingSize() {
  const [size, select] = useState<Size>(() => {
    try {
      const value = notes().get('readingSize')
      return sizes.find(n => n === value) ?? 'auto'
    } catch { return 'auto' }
  })
  useEffect(() => {
    const sync = (event: Event) => select((event as CustomEvent<Size>).detail)
    window.addEventListener('fictionwick:reading-size', sync)
    return () => window.removeEventListener('fictionwick:reading-size', sync)
  }, [])
  function setSize(value: Size) {
    window.dispatchEvent(new CustomEvent('fictionwick:reading-size', { detail: value }))
    try { notes().set('readingSize', value) } catch { window.dispatchEvent(new Event('fictionwick:preference-error')) }
  }
  return { size, setSize }
}

export function ReadingSize({ size, setSize }: ReturnType<typeof useReadingSize>) {
  const { t } = useLanguage()
  const [expanded, toggle] = useState(false)
  const popover = useId()
  const root = useRef<HTMLDivElement>(null)
  const control = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!expanded) return
    const dismiss = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) toggle(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [expanded])
  function close() {
    toggle(false)
    control.current?.focus({ preventScroll: true })
  }
  return <div className="readingSize" ref={root} onKeyDown={event => {
    if (expanded && event.key === 'Escape') {
      event.stopPropagation()
      close()
    }
  }}>
    <Button ref={control} type="button" aria-label={t('阅读字号', 'Text size')} title={t('阅读字号', 'Text size')}
      aria-expanded={expanded} aria-controls={expanded ? popover : undefined} onClick={() => toggle(!expanded)}>
      <RiFontSize />
    </Button>
    {expanded && <div id={popover} role="group" aria-label={t('选择阅读字号', 'Choose reading size')}>
      <span>{t('阅读字号', 'Text size')}</span>
      <div>
        {sizes.map(choice => <Button type="button" key={choice} aria-pressed={size === choice}
          aria-label={choice === 'auto' ? t('自动字号', 'Automatic size') : choice + t(' 像素', ' pixels')} onClick={() => {
            setSize(choice)
            close()
          }}>{choice === 'auto' ? t('自动', 'Auto') : choice}</Button>)}
      </div>
    </div>}
  </div>
}
