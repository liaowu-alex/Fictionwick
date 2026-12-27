import { useEffect, useRef, useState } from 'react'
import { RiGlobalLine } from '@remixicon/react'
import { Button } from '../../boardui'
import { useLanguage } from '../../i18n'
import { ScenePicker } from '../../pages/Home/scenePicker'

export function DeskAppearance() {
  const { english, setEnglish, mood, setMood, t } = useLanguage()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [open])
  return <div className="studioPrefs" ref={root} role="group" aria-label={t('工作台偏好', 'Studio preferences')}
    onKeyDown={event => { if (open && event.key === 'Escape') event.stopPropagation() }}>
    <ScenePicker mood={mood} english={english} choose={setMood} open={open} setOpen={setOpen} />
    <Button className="deskLanguage" title={t('English', '简体中文')}
      aria-label={t('切换到英文 · English', 'Switch to Chinese · 中文')}
      onClick={() => { setOpen(false); setEnglish(!english) }}>
      <RiGlobalLine aria-hidden />{t('EN', '中文')}
    </Button>
  </div>
}
