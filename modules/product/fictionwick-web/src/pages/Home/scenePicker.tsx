import { Button } from '../../boardui'
import { Chevron } from '../../boardui/Chevron'
import { useRef, type KeyboardEvent } from 'react'
import { RiCheckLine, RiMoonClearLine, RiPaletteLine, RiSunLine } from '@remixicon/react'
import './scenePicker.css'

const scenes = [
  { id: 'clear', zh: '晴日', en: 'Daylight', icon: RiSunLine },
  { id: 'monet', zh: '莫奈点彩', en: 'Monet', icon: RiPaletteLine },
  { id: 'night', zh: '月夜', en: 'Moonlight', icon: RiMoonClearLine },
] as const
export type Mood = typeof scenes[number]['id']
export function ScenePicker({ mood, english, choose, open, setOpen }: {
  mood: Mood; english: boolean; choose: (next: Mood) => void
  open: boolean; setOpen: (value: boolean) => void
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const current = scenes.find(scene => scene.id === mood)!
  const label = english ? 'Change scenery' : '切换风景'
  const name = english ? current.en : current.zh
  function dismiss() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setOpen(true)
      }
      return
    }
    if (event.key === 'Escape' || event.key === 'Tab') return dismiss()
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')]
    const index = items.findIndex(item => item === event.target)
    const moves: Record<string, number> = {
      ArrowUp: (index + items.length - 1) % items.length, ArrowDown: (index + 1) % items.length,
      Home: 0, End: items.length - 1,
    }
    if (Object.hasOwn(moves, event.key)) {
      event.preventDefault()
      items[moves[event.key]].focus()
    }
  }
  return <div className="fwScenePicker" data-menu="" onKeyDown={navigate}>
    <Button type="button" ref={trigger} className="fwSceneTrigger" title={label} aria-label={label + ' · ' + name}
      aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
      <current.icon aria-hidden /><span>{!english && mood === 'monet' ? '点彩' : name}</span><Chevron direction="up" />
    </Button>
    {open && <div className="fwSceneOptions" role="menu" aria-label={label}>
      {scenes.map(({ id, zh, en, icon: Icon }) =>
        <Button key={id} type="button" role="menuitemradio" data-scene={id} aria-checked={id === mood}
          autoFocus={id === mood} tabIndex={-1} onClick={() => { choose(id); dismiss() }}>
          <Icon aria-hidden />{english ? en : zh}{id === mood && <RiCheckLine aria-hidden />}
        </Button>)}
    </div>}
  </div>
}
